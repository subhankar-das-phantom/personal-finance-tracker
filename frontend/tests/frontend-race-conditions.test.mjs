import test from 'node:test';
import assert from 'node:assert/strict';
import { loadComponentModule, createUiMocks, createReactHarness } from './helpers/testEnv.mjs';

function setupBrowserGlobals() {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.document = {
    body: { style: { overflow: '' } },
  };
  globalThis.window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    confirm: () => true,
    alert: () => {},
  };
}

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// ---------------------------------------------------------------------------
// Race 1: AmortizationScheduleModal Out-of-Order Async Response Race
// ---------------------------------------------------------------------------

test('Frontend Race 1: AmortizationScheduleModal rejects stale Debt A response after switching to fast Debt B', async () => {
  setupBrowserGlobals();
  const harness = createReactHarness();
  const R = harness.ReactImpl;

  const debtA = {
    _id: 'debt-A',
    title: 'Slow Loan A',
    counterparty: 'Bank A',
    isEmi: true,
    repaymentType: 'emi',
    totalPayable: 10000,
    totalPaid: 1000,
  };
  const debtB = {
    _id: 'debt-B',
    title: 'Fast Loan B',
    counterparty: 'Bank B',
    isEmi: true,
    repaymentType: 'emi',
    totalPayable: 20000,
    totalPaid: 2000,
  };

  const mockDebtService = {
    getSchedule: async (id) => {
      if (id === 'debt-A') {
        await delay(80);
        return {
          schedule: [
            {
              installmentNumber: 1,
              dueDate: '2026-01-05',
              installmentAmount: 1111,
              principalComponent: 1000,
              interestComponent: 111,
              closingBalance: 9000,
              isPaid: false,
            },
          ],
        };
      }
      await delay(10);
      return {
        schedule: [
          {
            installmentNumber: 1,
            dueDate: '2026-02-05',
            installmentAmount: 2222,
            principalComponent: 2000,
            interestComponent: 222,
            closingBalance: 18000,
            isPaid: false,
          },
        ],
      };
    },
    getDebtById: async (id) => {
      if (id === 'debt-A') {
        await delay(80);
        return {
          _id: 'debt-A',
          payments: [{ _id: 'pay-A', amount: 1111, paymentDate: '2026-01-05', notes: 'STALE_DEBT_A_LOG' }],
        };
      }
      await delay(10);
      return {
        _id: 'debt-B',
        payments: [{ _id: 'pay-B', amount: 2222, paymentDate: '2026-02-05', notes: 'FRESH_DEBT_B_LOG' }],
      };
    },
    deletePayment: async () => ({}),
  };

  const { AmortizationScheduleModal } = await loadComponentModule(
    'src/components/debt/AmortizationScheduleModal.jsx',
    {
      mocks: {
        ...createUiMocks(R),
        'services/debtService': { __esModule: true, default: mockDebtService },
        'context/CurrencyContext': {
          __esModule: true,
          useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
        },
        'context/WalletContext': {
          __esModule: true,
          useWallet: () => ({ refreshAllFinancialData: () => {} }),
        },
      },
      reactImpl: R,
    }
  );

  // Mount with slow Debt A, then immediately switch to fast Debt B
  const modal = harness.mount(AmortizationScheduleModal, {
    isOpen: true,
    onClose: () => {},
    debt: debtA,
  });

  await delay(5);
  modal.rerender({ isOpen: true, onClose: () => {}, debt: debtB });

  // Wait for fast Debt B (10ms) to resolve
  await delay(25);
  modal.flush();

  // Switch to Payment History tab to inspect debtDetails.payments as well
  const historyBtn = modal.findAll(
    (n) => n.type === 'button' && modal.getText(n).includes('Payment History')
  )[0];
  assert.ok(historyBtn, 'Payment History tab button should render');
  historyBtn.props.onClick();
  modal.flush();

  const beforeLateA = modal.getText(modal.getTree());
  assert.ok(
    beforeLateA.includes('FRESH_DEBT_B_LOG'),
    'Expected Debt B payment log after fast response settled'
  );

  // Now wait for slow Debt A (80ms) to settle out-of-order
  await delay(80);
  modal.flush();

  const afterLateA = modal.getText(modal.getTree());
  modal.unmount();

  assert.ok(
    afterLateA.includes('FRESH_DEBT_B_LOG') && !afterLateA.includes('STALE_DEBT_A_LOG'),
    'RACE CONDITION HIT (AmortizationScheduleModal.jsx): Slow Debt A response (80ms) overwrote fast Debt B (10ms) debtDetails/scheduleData because loadData() has no AbortController or stale-request guard.'
  );
});

// ---------------------------------------------------------------------------
// Race 2: RepaymentModal Rapid Double-Submit, Date.now() Idempotency Key & Double Refresh
// ---------------------------------------------------------------------------

test('Frontend Race 2a: RepaymentModal prevents concurrent double-submit and preserves stable idempotencyKey per session', async () => {
  setupBrowserGlobals();
  const harness = createReactHarness();
  const R = harness.ReactImpl;

  const submittedPayloads = [];
  const debt = {
    _id: 'debt-1',
    title: 'Car EMI',
    counterparty: 'HDFC',
    type: 'borrowed',
    repaymentType: 'emi',
    isEmi: true,
    emiAmount: 5000,
    remainingAmount: 50000,
  };

  const { RepaymentModal } = await loadComponentModule('src/components/debt/RepaymentModal.jsx', {
    mocks: {
      ...createUiMocks(R),
      'context/WalletContext': {
        __esModule: true,
        useWallet: () => ({
          activeWallets: [{ _id: 'w1', name: 'Checking', balance: 25000 }],
          refreshAllFinancialData: () => {},
        }),
      },
      'context/CurrencyContext': {
        __esModule: true,
        useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
      },
    },
    reactImpl: R,
  });

  const modal = harness.mount(RepaymentModal, {
    isOpen: true,
    onClose: () => {},
    debt,
    onPaymentRecorded: async (debtId, payload) => {
      submittedPayloads.push({ debtId, payload });
      await delay(30);
    },
  });

  const form = modal.findAll((n) => n.type === 'form')[0];
  assert.ok(form, 'Repayment form should render');

  // Fire two rapid submit events 3ms apart before React re-renders disabled state
  const p1 = form.props.onSubmit({ preventDefault: () => {} });
  await delay(3);
  const p2 = form.props.onSubmit({ preventDefault: () => {} });

  await Promise.all([p1, p2]);
  modal.unmount();

  const keys = submittedPayloads.map((s) => s.payload.idempotencyKey);
  assert.equal(
    submittedPayloads.length,
    1,
    `RACE CONDITION HIT (RepaymentModal.jsx): Rapid double-submit before re-render dispatched ${submittedPayloads.length} concurrent requests with distinct Date.now() idempotencyKeys (${JSON.stringify(keys)}) instead of locking synchronously via useRef and keeping one session idempotencyKey.`
  );
});

test('Frontend Race 2b: RepaymentModal idempotencyKey stays identical across retry within same modal session', async () => {
  setupBrowserGlobals();
  const harness = createReactHarness();
  const R = harness.ReactImpl;

  const observedKeys = [];
  let attempt = 0;
  const debt = {
    _id: 'debt-1',
    title: 'Car EMI',
    counterparty: 'HDFC',
    type: 'borrowed',
    repaymentType: 'emi',
    isEmi: true,
    emiAmount: 5000,
    remainingAmount: 50000,
  };

  const { RepaymentModal } = await loadComponentModule('src/components/debt/RepaymentModal.jsx', {
    mocks: {
      ...createUiMocks(R),
      'context/WalletContext': {
        __esModule: true,
        useWallet: () => ({
          activeWallets: [{ _id: 'w1', name: 'Checking', balance: 25000 }],
          refreshAllFinancialData: () => {},
        }),
      },
      'context/CurrencyContext': {
        __esModule: true,
        useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
      },
    },
    reactImpl: R,
  });

  const modal = harness.mount(RepaymentModal, {
    isOpen: true,
    onClose: () => {},
    debt,
    onPaymentRecorded: async (_id, payload) => {
      attempt += 1;
      observedKeys.push(payload.idempotencyKey);
      if (attempt === 1) {
        throw new Error('Network timeout');
      }
    },
  });

  const form = () => modal.findAll((n) => n.type === 'form')[0];
  await form().props.onSubmit({ preventDefault: () => {} });
  modal.flush();
  await delay(5);
  await form().props.onSubmit({ preventDefault: () => {} });
  modal.unmount();

  assert.equal(observedKeys.length, 2);
  assert.equal(
    observedKeys[0],
    observedKeys[1],
    `RACE CONDITION HIT (RepaymentModal.jsx): Retrying the same payment within one modal session generated two different Date.now() keys (${observedKeys[0]} vs ${observedKeys[1]}), defeating backend idempotency deduplication.`
  );
});

test('Frontend Race 2c: DebtPage + RepaymentModal does not invoke refreshAllFinancialData twice for one payment', async () => {
  setupBrowserGlobals();
  const harness = createReactHarness();
  const R = harness.ReactImpl;

  let refreshCount = 0;
  const sampleDebt = {
    _id: 'debt-1',
    title: 'Car EMI',
    counterparty: 'HDFC',
    type: 'borrowed',
    repaymentType: 'emi',
    isEmi: true,
    emiAmount: 5000,
    remainingAmount: 50000,
    totalPayable: 50000,
    totalPaid: 0,
    status: 'active',
  };

  const AuthContext = R.createContext({ token: 'tok' });
  const { DebtPage } = await loadComponentModule('src/pages/DebtPage.jsx', {
    mocks: {
      ...createUiMocks(R),
      'context/AuthContext': { __esModule: true, AuthContext },
      'context/WalletContext': {
        __esModule: true,
        useWallet: () => ({
          activeWallets: [{ _id: 'w1', name: 'Bank', balance: 50000 }],
          refreshAllFinancialData: () => {
            refreshCount += 1;
          },
        }),
      },
      'context/CurrencyContext': {
        __esModule: true,
        useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
      },
      'hooks/useApi': {
        __esModule: true,
        useApi: (key) => {
          if (key === 'debts') return { data: { debts: [sampleDebt] }, isLoading: false, isValidating: false, mutate: () => {} };
          return { data: null, isLoading: false, mutate: () => {} };
        },
        globalMutate: () => {},
      },
      'services/debtService': {
        __esModule: true,
        default: { recordPayment: async () => ({ ok: true }) },
      },
    },
    reactImpl: R,
  });

  const page = harness.mount(DebtPage);
  // Open RepaymentModal by clicking "Pay EMI"
  const payBtn = page.findAll((n) => n.type === 'button' && page.getText(n).includes('Pay EMI'))[0];
  payBtn.props.onClick();
  page.flush();

  const form = page.findAll((n) => n.type === 'form')[0];
  assert.ok(form, 'RepaymentModal form should be open');
  await form.props.onSubmit({ preventDefault: () => {} });
  page.flush();
  page.unmount();

  assert.equal(
    refreshCount,
    1,
    `RACE CONDITION / REDUNDANT REVALIDATION HIT: Recording 1 payment called refreshAllFinancialData() ${refreshCount} times (once in DebtPage.handleRecordPayment -> refreshData() and again in RepaymentModal.handleSubmit).`
  );
});

// ---------------------------------------------------------------------------
// Race 3: WalletContext Stale Closure & Incomplete useMemo / useCallback Deps
// ---------------------------------------------------------------------------

test('Frontend Race 3: WalletContext archiveWallet/deleteWallet stability & stale closure check', async () => {
  setupBrowserGlobals();
  const harness = createReactHarness();
  const R = harness.ReactImpl;

  const AuthContext = R.createContext({ token: 'tok' });
  const archiveCalls = [];
  const deleteCalls = [];

  const { WalletProvider, useWallet } = await loadComponentModule('src/context/WalletContext.jsx', {
    mocks: {
      'context/AuthContext': { __esModule: true, AuthContext },
      'hooks/useApi': {
        __esModule: true,
        useApi: () => ({
          data: {
            wallets: [
              { _id: 'w1', name: 'Checking', isArchived: false },
              { _id: 'w2', name: 'Savings', isArchived: false },
            ],
            summary: { totalBalance: 1000 },
          },
          isLoading: false,
          mutate: () => {},
        }),
        globalMutate: () => {},
      },
      'services/walletService': {
        __esModule: true,
        default: {
          archiveWallet: async (id) => {
            archiveCalls.push(id);
            return { data: { archived: id } };
          },
          deleteWallet: async (id) => {
            deleteCalls.push(id);
            return { data: { deleted: id } };
          },
        },
      },
      'services/transferService': { __esModule: true, default: {} },
    },
    reactImpl: R,
  });

  const snapshots = [];
  const Consumer = () => {
    const ctx = useWallet();
    snapshots.push(ctx);
    return R.createElement('div', null, ctx.activeWalletId);
  };

  const mounted = harness.mount(() =>
    R.createElement(WalletProvider, null, R.createElement(Consumer))
  );

  // Initial state: activeWalletId === 'all'
  const initialSnapshot = snapshots[0];
  assert.equal(initialSnapshot.activeWalletId, 'all');

  // Switch activeWalletId to 'w1'
  initialSnapshot.setActiveWalletId('w1');
  mounted.flush();
  const afterSelectSnapshot = snapshots[snapshots.length - 1];
  assert.equal(afterSelectSnapshot.activeWalletId, 'w1');

  // 1. Fresh value.archiveWallet('w1') after re-render works because activeWalletId is in useMemo deps:
  await afterSelectSnapshot.archiveWallet('w1');
  mounted.flush();
  assert.equal(snapshots[snapshots.length - 1].activeWalletId, 'all');

  // 2. Now switch to 'w2', then invoke the stale archiveWallet captured from initialSnapshot (when activeWalletId was 'all')
  snapshots[snapshots.length - 1].setActiveWalletId('w2');
  mounted.flush();
  assert.equal(snapshots[snapshots.length - 1].activeWalletId, 'w2');

  // Also test reference stability across unrelated modal state toggle
  const beforeModalToggle = snapshots[snapshots.length - 1];
  beforeModalToggle.setIsManageWalletsOpen(true);
  mounted.flush();
  const afterModalToggle = snapshots[snapshots.length - 1];

  await initialSnapshot.archiveWallet('w2');
  mounted.flush();
  const activeIdAfterStaleArchive = snapshots[snapshots.length - 1].activeWalletId;
  mounted.unmount();

  const referenceStable = beforeModalToggle.archiveWallet === afterModalToggle.archiveWallet;
  const staleClosureReset = activeIdAfterStaleArchive === 'all';
  assert.ok(
    referenceStable && staleClosureReset,
    `RACE CONDITION HIT (WalletContext.jsx): [1] archiveWallet/deleteWallet identity unstable across unrelated modal toggle (referenceStable=${referenceStable}, useCallback imported but unused, handlers omitted from value useMemo deps); [2] stale archiveWallet('w2') captured while activeWalletId='all' failed to reset activeWalletId from 'w2' to 'all' (actual='${activeIdAfterStaleArchive}').`
  );
});

// ---------------------------------------------------------------------------
// Race 4: DebtModal / TransferModal / TransactionForm Async activeWallets Mount Race
// ---------------------------------------------------------------------------

test('Frontend Race 4a: DebtModal defaults walletId when activeWallets resolves 50ms after isOpen becomes true', async () => {
  setupBrowserGlobals();
  const harness = createReactHarness();
  const R = harness.ReactImpl;

  let currentWallets = [];
  const { DebtModal } = await loadComponentModule('src/components/debt/DebtModal.jsx', {
    mocks: {
      ...createUiMocks(R),
      'context/WalletContext': {
        __esModule: true,
        useWallet: () => ({ activeWallets: currentWallets }),
      },
      'context/CurrencyContext': {
        __esModule: true,
        useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
      },
    },
    reactImpl: R,
  });

  // Mount open while activeWallets is still fetching ([])
  const modal = harness.mount(DebtModal, { isOpen: true, onClose: () => {}, onSave: async () => {} });
  const getWalletSelect = () =>
    modal.findAll((n) => n.type === 'select' && modal.getText(n).includes('Not linked to any wallet'))[0];

  assert.equal(getWalletSelect().props.value, '');

  // 50ms later, activeWallets resolves and component re-renders
  await delay(50);
  currentWallets = [{ _id: 'w1', name: 'Checking', balance: 15000 }];
  modal.rerender({ isOpen: true, onClose: () => {}, onSave: async () => {} });

  const walletIdAfterResolve = getWalletSelect().props.value;
  modal.unmount();

  assert.equal(
    walletIdAfterResolve,
    'w1',
    `RACE CONDITION HIT (DebtModal.jsx): activeWallets resolved 50ms after modal opened, but walletId remained '${walletIdAfterResolve}' instead of 'w1' because activeWallets was omitted from useEffect deps [isOpen, debt?._id] and wasOpenRef was already true.`
  );
});

test('Frontend Race 4b: TransferModal defaults fromWalletId/toWalletId when activeWallets resolves 50ms after mount', async () => {
  setupBrowserGlobals();
  const harness = createReactHarness();
  const R = harness.ReactImpl;

  let currentWallets = [];
  const { default: TransferModal } = await loadComponentModule('src/components/TransferModal.jsx', {
    mocks: {
      ...createUiMocks(R),
      'context/WalletContext': {
        __esModule: true,
        useWallet: () => ({
          activeWallets: currentWallets,
          activeWalletId: 'all',
          createTransfer: async () => {},
        }),
      },
      'context/CurrencyContext': {
        __esModule: true,
        useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
      },
    },
    reactImpl: R,
  });

  const modal = harness.mount(TransferModal, { isOpen: true, onClose: () => {} });
  await delay(50);
  currentWallets = [
    { _id: 'w1', name: 'Checking', balance: 5000 },
    { _id: 'w2', name: 'Savings', balance: 12000 },
  ];
  modal.rerender({ isOpen: true, onClose: () => {} });

  const selects = modal.findAll((n) => n.type === 'select');
  const fromVal = selects[0]?.props?.value;
  const toVal = selects[1]?.props?.value;
  modal.unmount();

  assert.equal(
    fromVal,
    'w1',
    `RACE CONDITION HIT (TransferModal.jsx): activeWallets resolved 50ms after open, but fromWalletId remained '${fromVal}' and toWalletId remained '${toVal}' because activeWallets was omitted from useEffect deps [isOpen] and wasOpenRef was already true.`
  );
  assert.equal(toVal, 'w2');
});

test('Frontend Race 4c: TransactionForm defaults walletId when activeWallets resolves 50ms after mount', async () => {
  setupBrowserGlobals();
  const harness = createReactHarness();
  const R = harness.ReactImpl;

  let currentWallets = [];
  const AuthContext = R.createContext({ token: 'tok' });
  const { default: TransactionForm } = await loadComponentModule('src/components/TransactionForm.jsx', {
    mocks: {
      ...createUiMocks(R),
      'context/AuthContext': { __esModule: true, AuthContext },
      'context/WalletContext': {
        __esModule: true,
        useWallet: () => ({ activeWallets: currentWallets, activeWalletId: 'all' }),
      },
      'context/CurrencyContext': {
        __esModule: true,
        useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
      },
      'hooks/useApi': {
        __esModule: true,
        useApi: () => ({ data: { customExpense: [], customIncome: [] }, mutate: () => {} }),
        globalMutate: () => {},
      },
    },
    reactImpl: R,
  });

  const formMount = harness.mount(TransactionForm, { onSubmit: async () => {}, transaction: null });
  await delay(50);
  currentWallets = [{ _id: 'w1', name: 'Checking', balance: 5000 }];
  formMount.rerender({ onSubmit: async () => {}, transaction: null });

  const walletSelect = formMount.findAll(
    (n) => n.type === 'select' && formMount.getText(n).includes('Checking')
  )[0];
  assert.ok(walletSelect, 'Wallet select should render once activeWallets resolves');

  const selectedWalletId = walletSelect.props.value;
  formMount.unmount();

  assert.equal(
    selectedWalletId,
    'w1',
    `RACE CONDITION HIT (TransactionForm.jsx): activeWallets resolved 50ms after mount, but walletId remained '${selectedWalletId}' instead of 'w1' (and validateForm() will reject submission with 'Please select a wallet').`
  );
});
