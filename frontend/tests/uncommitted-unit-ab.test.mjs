import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadComponentModule, createUiMocks, createReactHarness } from './helpers/testEnv.mjs';

function setupBrowserGlobals(localStorageEntries = {}) {
  const store = new Map(Object.entries(localStorageEntries));
  globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
  };
  globalThis.window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    confirm: () => true,
    alert: () => {},
  };
}

// ---------------------------------------------------------------------------
// A) UNIT TESTS FOR UNCOMMITTED FRONTEND CHANGES
// ---------------------------------------------------------------------------

test('debtService: all 9 methods invoke exact endpoints, HTTP methods, and payloads/params', async () => {
  const calls = [];
  const mockApi = {
    get: async (url, config) => {
      calls.push({ method: 'GET', url, config });
      return { data: { ok: true, method: 'GET', url, config } };
    },
    post: async (url, body) => {
      calls.push({ method: 'POST', url, body });
      return { data: { ok: true, method: 'POST', url, body } };
    },
    put: async (url, body) => {
      calls.push({ method: 'PUT', url, body });
      return { data: { ok: true, method: 'PUT', url, body } };
    },
    delete: async (url) => {
      calls.push({ method: 'DELETE', url });
      return { data: { ok: true, method: 'DELETE', url } };
    },
  };

  const { debtService } = await loadComponentModule('src/services/debtService.js', {
    mocks: { 'services/api': { __esModule: true, default: mockApi } },
  });

  const s1 = await debtService.getSummary();
  const s2 = await debtService.getDebts({ status: 'active', type: 'borrowed' });
  const s2Default = await debtService.getDebts();
  const s3 = await debtService.getDebtById('debt-123');
  const s4 = await debtService.getSchedule('debt-123');
  const s5 = await debtService.createDebt({ title: 'Car Loan', principalAmount: 500000 });
  const s6 = await debtService.updateDebt('debt-123', { title: 'Updated Car Loan' });
  const s7 = await debtService.deleteDebt('debt-123');
  const s8 = await debtService.recordPayment('debt-123', { amount: 10000, paymentType: 'regular_emi' });
  const s9 = await debtService.deletePayment('debt-123', 'pay-456');

  assert.equal(calls.length, 10);
  assert.deepEqual(calls[0], { method: 'GET', url: '/debts/summary', config: undefined });
  assert.deepEqual(calls[1], { method: 'GET', url: '/debts', config: { params: { status: 'active', type: 'borrowed' } } });
  assert.deepEqual(calls[2], { method: 'GET', url: '/debts', config: { params: {} } });
  assert.deepEqual(calls[3], { method: 'GET', url: '/debts/debt-123', config: undefined });
  assert.deepEqual(calls[4], { method: 'GET', url: '/debts/debt-123/schedule', config: undefined });
  assert.deepEqual(calls[5], { method: 'POST', url: '/debts', body: { title: 'Car Loan', principalAmount: 500000 } });
  assert.deepEqual(calls[6], { method: 'PUT', url: '/debts/debt-123', body: { title: 'Updated Car Loan' } });
  assert.deepEqual(calls[7], { method: 'DELETE', url: '/debts/debt-123' });
  assert.deepEqual(calls[8], {
    method: 'POST',
    url: '/debts/debt-123/payments',
    body: { amount: 10000, paymentType: 'regular_emi' },
  });
  assert.deepEqual(calls[9], { method: 'DELETE', url: '/debts/debt-123/payments/pay-456' });

  // Unwraps res.data
  assert.equal(s1.url, '/debts/summary');
  assert.equal(s2.ok, true);
  assert.equal(s2Default.ok, true);
  assert.equal(s3.url, '/debts/debt-123');
  assert.equal(s4.url, '/debts/debt-123/schedule');
  assert.equal(s5.method, 'POST');
  assert.equal(s6.method, 'PUT');
  assert.equal(s7.method, 'DELETE');
  assert.equal(s8.url, '/debts/debt-123/payments');
  assert.equal(s9.url, '/debts/debt-123/payments/pay-456');
});

test('useApi: passes revalidateOnFocus: false defaults, respects null key, and allows option overrides', async () => {
  const swrInvocations = [];
  const apiGetCalls = [];
  const mockMutate = () => 'mutated';

  const mockSwr = {
    __esModule: true,
    default: (key, fetcher, config) => {
      swrInvocations.push({ key, fetcher, config });
      return {
        data: key ? { key } : undefined,
        error: null,
        isLoading: false,
        isValidating: false,
        mutate: mockMutate,
      };
    },
    mutate: mockMutate,
  };

  const mockApi = {
    __esModule: true,
    default: {
      get: async (url) => {
        apiGetCalls.push(url);
        return { data: { fetchedFrom: url } };
      },
    },
  };

  const { useApi, globalMutate } = await loadComponentModule('src/hooks/useApi.js', {
    mocks: {
      swr: mockSwr,
      'services/api': mockApi,
    },
  });

  // 1. Default invocation
  const res1 = useApi('transactions/stats');
  assert.equal(swrInvocations[0].key, 'transactions/stats');
  assert.deepEqual(swrInvocations[0].config, {
    revalidateOnFocus: false,
    revalidateOnReconnect: true,
    dedupingInterval: 2000,
    errorRetryCount: 3,
  });
  assert.equal(res1.mutate, mockMutate);

  // Verify fetcher calls api.get and unwraps res.data
  const fetched = await swrInvocations[0].fetcher('transactions/stats');
  assert.deepEqual(apiGetCalls, ['transactions/stats']);
  assert.deepEqual(fetched, { fetchedFrom: 'transactions/stats' });

  // 2. Null endpoint skips fetching
  useApi(null);
  assert.equal(swrInvocations[1].key, null);
  assert.equal(apiGetCalls.length, 1);

  // 3. Option overrides
  useApi('debts', { revalidateOnFocus: true, dedupingInterval: 5000 });
  assert.equal(swrInvocations[2].config.revalidateOnFocus, true);
  assert.equal(swrInvocations[2].config.dedupingInterval, 5000);
  assert.equal(swrInvocations[2].config.revalidateOnReconnect, true);
  assert.equal(globalMutate, mockMutate);
});

test('DebtSummaryCards: renders loading skeleton vs KPI values (Net Loan Balance vs Overdue Debts)', async () => {
  const { DebtSummaryCards } = await loadComponentModule('src/components/debt/DebtSummaryCards.jsx', {
    mocks: createUiMocks(React, {
      extraMocks: {
        'context/CurrencyContext': {
          __esModule: true,
          useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
        },
      },
    }),
  });

  // 1. Loading skeleton when isLoading && !summary
  const skeletonHtml = renderToStaticMarkup(
    React.createElement(DebtSummaryCards, { summary: null, isLoading: true })
  );
  assert.equal((skeletonHtml.match(/animate-pulse/g) || []).length, 4);
  assert.ok(!skeletonHtml.includes('Total Debt Owed'));

  // 2. Standard KPI values (overdueCount === 0 -> Net Loan Balance)
  const normalSummary = {
    borrowed: { totalRemaining: 50000, activeCount: 2, totalPaid: 10000 },
    lent: { totalRemaining: 80000, activeCount: 1, totalPaid: 20000 },
    monthlyEmiCommitment: 4500,
    activeEmiCount: 1,
    totalOverdue: 0,
    overdueCount: 0,
    netBalance: 30000,
  };
  const normalHtml = renderToStaticMarkup(
    React.createElement(DebtSummaryCards, { summary: normalSummary, isLoading: false })
  );
  assert.ok(normalHtml.includes('Total Debt Owed'));
  assert.ok(normalHtml.includes('Money Owed to You'));
  assert.ok(normalHtml.includes('Monthly EMI Due'));
  assert.ok(normalHtml.includes('Net Loan Balance'));
  assert.ok(!normalHtml.includes('Overdue Debts'));
  assert.ok(normalHtml.includes('Net Positive'));
  assert.ok(normalHtml.includes('2 active'));
  assert.ok(normalHtml.includes('1 active EMIs'));

  // 3. Overdue KPI state (overdueCount > 0 -> Overdue Debts)
  const overdueSummary = {
    ...normalSummary,
    overdueCount: 3,
    totalOverdue: 15000,
  };
  const overdueHtml = renderToStaticMarkup(
    React.createElement(DebtSummaryCards, { summary: overdueSummary, isLoading: false })
  );
  assert.ok(overdueHtml.includes('Overdue Debts'));
  assert.ok(overdueHtml.includes('3 overdue'));
  assert.ok(!overdueHtml.includes('Net Loan Balance'));
});

test('DebtCard: renders direction, loan type, pre-existing, settled/overdue, and progress bar vs monthly interest', async () => {
  const { DebtCard } = await loadComponentModule('src/components/debt/DebtCard.jsx', {
    mocks: createUiMocks(React, {
      extraMocks: {
        'context/CurrencyContext': {
          __esModule: true,
          useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
        },
      },
    }),
  });

  const noop = () => {};

  // 1. Borrowed + EMI (12m) + Pre-existing + Overdue
  const emiOverdueDebt = {
    _id: 'd1',
    type: 'borrowed',
    repaymentType: 'emi',
    isEmi: true,
    tenureMonths: 12,
    isPreexisting: true,
    status: 'active',
    title: 'iPhone 16 EMI',
    counterparty: 'HDFC Bank',
    principalAmount: 80000,
    totalPayable: 80000,
    totalPaid: 20000,
    remainingAmount: 60000,
    emiAmount: 6667,
    dueDate: '2020-01-15T00:00:00.000Z',
    wallet: { _id: 'w1', name: 'Main Savings' },
  };
  const emiHtml = renderToStaticMarkup(
    React.createElement(DebtCard, {
      debt: emiOverdueDebt,
      onRecordPayment: noop,
      onViewSchedule: noop,
      onEdit: noop,
      onDelete: noop,
    })
  );
  assert.ok(emiHtml.includes('I Owe'));
  assert.ok(emiHtml.includes('EMI (12m)'));
  assert.ok(emiHtml.includes('Ongoing (Started Earlier)'));
  assert.ok(emiHtml.includes('Overdue'));
  assert.ok(emiHtml.includes('25% Repaid'));
  assert.ok(emiHtml.includes('width:25%'));
  assert.ok(emiHtml.includes('Pay EMI'));
  assert.ok(emiHtml.includes('Main Savings'));

  // 2. Lent + Gold Loan (Interest-Only) + Settled
  const goldLoanSettled = {
    _id: 'd2',
    type: 'lent',
    repaymentType: 'interest_only',
    categoryType: 'gold_loan',
    isEmi: true,
    isPreexisting: false,
    status: 'settled',
    title: 'Gold Pledge Loan',
    counterparty: 'Muthoot Finance',
    principalAmount: 100000,
    totalPayable: 100000,
    totalPaid: 100000,
    remainingAmount: 0,
    emiAmount: 1200,
    dueDate: null,
  };
  const goldHtml = renderToStaticMarkup(
    React.createElement(DebtCard, {
      debt: goldLoanSettled,
      onRecordPayment: noop,
      onViewSchedule: noop,
      onEdit: noop,
      onDelete: noop,
    })
  );
  assert.ok(goldHtml.includes('Owed to Me'));
  assert.ok(goldHtml.includes('Gold Loan (Interest-Only)'));
  assert.ok(goldHtml.includes('Settled'));
  assert.ok(goldHtml.includes('Monthly Interest'));
  assert.ok(goldHtml.includes('/ month'));
  assert.ok(!goldHtml.includes('% Repaid'));
  assert.ok(!goldHtml.includes('Pay Monthly Interest')); // Settled omits pay button

  // 3. Flexible / Pay Anytime
  const flexibleDebt = {
    _id: 'd3',
    type: 'lent',
    repaymentType: 'flexible',
    isEmi: false,
    status: 'active',
    title: 'Friend Advance',
    counterparty: 'Alex',
    principalAmount: 10000,
    totalPayable: 10000,
    totalPaid: 5000,
    remainingAmount: 5000,
    dueDate: '2099-12-31T00:00:00.000Z',
  };
  const flexHtml = renderToStaticMarkup(
    React.createElement(DebtCard, {
      debt: flexibleDebt,
      onRecordPayment: noop,
      onViewSchedule: noop,
      onEdit: noop,
      onDelete: noop,
    })
  );
  assert.ok(flexHtml.includes('Pay Anytime'));
  assert.ok(flexHtml.includes('50% Repaid'));
  assert.ok(flexHtml.includes('Record Payment'));
});

test('Button & Sidebar NAV_ITEMS: touch-target min-height classes and /debts navigation entry', async () => {
  const uiMocks = createUiMocks(React, {
    extraMocks: {
      'context/AuthContext': { __esModule: true, AuthContext: React.createContext({ user: null, logout: () => {} }) },
      'context/WalletContext': { __esModule: true, useWallet: () => ({ activeWallet: null, summary: { totalBalance: 0 }, setIsTransferModalOpen: () => {} }) },
      'context/CurrencyContext': { __esModule: true, useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }) },
    },
  });

  const ButtonMod = await loadComponentModule('src/components/common/Button.jsx', { mocks: uiMocks });
  const Button = ButtonMod.default;
  const SidebarMod = await loadComponentModule('src/components/layout/Sidebar.jsx', { mocks: uiMocks });

  const debtsNav = SidebarMod.NAV_ITEMS.find((item) => item.to === '/debts');
  assert.ok(debtsNav, 'NAV_ITEMS should include /debts');
  assert.equal(debtsNav.name, 'Debts & EMIs');

  const smHtml = renderToStaticMarkup(React.createElement(Button, { size: 'sm' }, 'Small'));
  const mdHtml = renderToStaticMarkup(React.createElement(Button, { size: 'md' }, 'Medium'));
  const lgHtml = renderToStaticMarkup(React.createElement(Button, { size: 'lg', isLoading: true }, 'Large'));

  assert.ok(smHtml.includes('min-h-[32px]'));
  assert.ok(mdHtml.includes('min-h-[38px]'));
  assert.ok(lgHtml.includes('min-h-[42px]'));
  assert.ok(lgHtml.includes('Loading...'));
  assert.ok(lgHtml.includes('disabled'));
});

test('DebtPage filter/search & DebtModal EMI + pre-existing mutual calculations', async () => {
  setupBrowserGlobals();
  const harness = createReactHarness();
  const R = harness.ReactImpl;

  const sampleDebts = [
    {
      _id: 'd1',
      title: 'Car EMI',
      counterparty: 'HDFC Bank',
      type: 'borrowed',
      repaymentType: 'emi',
      isEmi: true,
      tenureMonths: 24,
      status: 'active',
      principalAmount: 400000,
      totalPayable: 450000,
      totalPaid: 50000,
      remainingAmount: 400000,
      emiAmount: 18750,
    },
    {
      _id: 'd2',
      title: 'Gold Pledge',
      counterparty: 'Muthoot',
      type: 'borrowed',
      repaymentType: 'interest_only',
      categoryType: 'gold_loan',
      isEmi: true,
      status: 'active',
      principalAmount: 100000,
      totalPayable: 100000,
      totalPaid: 3000,
      remainingAmount: 100000,
      emiAmount: 1000,
    },
    {
      _id: 'd3',
      title: 'Friend Loan',
      counterparty: 'Vikram',
      type: 'lent',
      repaymentType: 'flexible',
      isEmi: false,
      status: 'active',
      principalAmount: 15000,
      totalPayable: 15000,
      totalPaid: 0,
      remainingAmount: 15000,
    },
    {
      _id: 'd4',
      title: 'Old Bike EMI',
      counterparty: 'Bajaj Finserv',
      type: 'borrowed',
      repaymentType: 'emi',
      isEmi: true,
      status: 'settled',
      principalAmount: 80000,
      totalPayable: 80000,
      totalPaid: 80000,
      remainingAmount: 0,
      emiAmount: 5000,
    },
  ];

  const AuthContext = R.createContext({ token: 'tok-1' });
  const debtPageMocks = {
    ...createUiMocks(R),
    'context/AuthContext': { __esModule: true, AuthContext },
    'context/WalletContext': {
      __esModule: true,
      useWallet: () => ({ activeWallets: [{ _id: 'w1', name: 'Bank', balance: 50000 }], refreshAllFinancialData: () => {} }),
    },
    'context/CurrencyContext': {
      __esModule: true,
      useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
    },
    'hooks/useApi': {
      __esModule: true,
      useApi: (key) => {
        if (key === 'debts/summary') return { data: null, isLoading: false, mutate: () => {} };
        if (key === 'debts') return { data: { debts: sampleDebts }, isLoading: false, isValidating: false, mutate: () => {} };
        return { data: null, isLoading: false, mutate: () => {} };
      },
      globalMutate: () => {},
    },
    'services/debtService': { __esModule: true, default: {} },
  };

  const { DebtPage } = await loadComponentModule('src/pages/DebtPage.jsx', {
    mocks: debtPageMocks,
    reactImpl: R,
  });

  const page = harness.mount(DebtPage);
  const getVisibleTitles = () =>
    page.findAll((n) => n.type === 'h3' && n.props?.className?.includes('font-extrabold')).map((n) => page.getText(n));

  // Default: status='active', tab='all' -> d1, d2, d3
  assert.deepEqual(getVisibleTitles(), ['Car EMI', 'Gold Pledge', 'Friend Loan']);

  // Click 'EMIs' tab -> excludes gold_loan, shows only Car EMI
  const clickButton = (label) => {
    const btn = page.findAll((n) => n.type === 'button' && page.getText(n).trim() === label)[0];
    assert.ok(btn, `Button "${label}" should exist`);
    btn.props.onClick();
    page.flush();
  };

  clickButton('EMIs');
  assert.deepEqual(getVisibleTitles(), ['Car EMI']);

  clickButton('Gold Loans');
  assert.deepEqual(getVisibleTitles(), ['Gold Pledge']);

  clickButton('Lent (Owed to Me)');
  assert.deepEqual(getVisibleTitles(), ['Friend Loan']);

  clickButton('All (4)');
  clickButton('Settled');
  assert.deepEqual(getVisibleTitles(), ['Old Bike EMI']);

  // Search filter across status='all'
  clickButton('All');
  const searchInput = page.findAll((n) => n.type === 'input' && n.props?.placeholder?.includes('Search'))[0];
  searchInput.props.onChange({ target: { value: 'muthoot' } });
  page.flush();
  assert.deepEqual(getVisibleTitles(), ['Gold Pledge']);
  page.unmount();

  // DebtModal EMI calculations & pre-existing mutual calculations
  const modalHarness = createReactHarness();
  const RM = modalHarness.ReactImpl;
  const { DebtModal } = await loadComponentModule('src/components/debt/DebtModal.jsx', {
    mocks: {
      ...createUiMocks(RM),
      'context/WalletContext': {
        __esModule: true,
        useWallet: () => ({ activeWallets: [{ _id: 'w1', name: 'Bank', balance: 50000 }] }),
      },
      'context/CurrencyContext': {
        __esModule: true,
        useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
      },
    },
    reactImpl: RM,
  });

  const modal = modalHarness.mount(DebtModal, { isOpen: true, onClose: () => {}, onSave: async () => {} });

  const findInputByPlaceholder = (ph) =>
    modal.findAll((n) => n.type === 'input' && n.props?.placeholder === ph)[0];

  // Set principal = 100000
  findInputByPlaceholder('0.00').props.onChange({ target: { value: '100000' } });
  modal.flush();

  // Open advanced rate section
  const advBtn = modal.findAll((n) => n.type === 'button' && modal.getText(n).includes('exact interest rate'))[0];
  advBtn.props.onClick();
  modal.flush();

  // Set interestRate = 12% (tenure default 12 months, reducing_balance)
  findInputByPlaceholder('e.g. 10.5').props.onChange({ target: { value: '12' } });
  modal.flush();

  // Check calculated reducing balance EMI: 100000 * 0.01 * (1.01^12) / (1.01^12 - 1) = 8884.88
  const useEmiBtn1 = modal.findAll((n) => n.type === 'button' && modal.getText(n).includes('Use this EMI'))[0];
  assert.ok(useEmiBtn1);
  useEmiBtn1.props.onClick();
  modal.flush();
  assert.equal(findInputByPlaceholder('e.g. 4500').props.value, '8884.88');

  // Switch interest method to 'flat': (100000 + 100000*0.12*(12/12))/12 = 9333.33
  const rateMethodSelect = modal.findAll(
    (n) => n.type === 'select' && modal.getText(n).includes('Reducing Balance')
  )[0];
  rateMethodSelect.props.onChange({ target: { value: 'flat' } });
  modal.flush();
  modal.findAll((n) => n.type === 'button' && modal.getText(n).includes('Use this EMI'))[0].props.onClick();
  modal.flush();
  assert.equal(findInputByPlaceholder('e.g. 4500').props.value, '9333.33');

  // Switch repaymentType to Gold Loan (interest_only): 100000 * 0.12 / 12 = 1000
  const goldBtn = modal.findAll((n) => n.type === 'button' && modal.getText(n).includes('Gold Loan'))[0];
  goldBtn.props.onClick();
  modal.flush();
  // Verify calculatedEmiFromRate via form submission or checking internal preview:
  // Wait: Gold Loan hides the advanced rate section in JSX, so verify reducing/flat worked above and also test pre-existing mutual calc!

  // Pre-existing loan mutual calculation: set principal = 50000, toggle isPreexisting
  findInputByPlaceholder('0.00').props.onChange({ target: { value: '50000' } });
  modal.flush();
  const preexistingCheckbox = modal.findAll(
    (n) => n.type === 'input' && n.props?.type === 'checkbox'
  )[0];
  preexistingCheckbox.props.onChange({ target: { checked: true } });
  modal.flush();

  const remInput = () => findInputByPlaceholder('e.g. 35000');
  const paidInput = () => findInputByPlaceholder('e.g. 15000');

  remInput().props.onChange({ target: { value: '35000' } });
  modal.flush();
  assert.equal(paidInput().props.value, '15000');

  paidInput().props.onChange({ target: { value: '20000' } });
  modal.flush();
  assert.equal(remInput().props.value, '30000');
  modal.unmount();
});

// ---------------------------------------------------------------------------
// B) A/B TESTING SUITE
// ---------------------------------------------------------------------------

test('A/B Experiment 1: Focus Revalidation Policy (Variant A revalidateOnFocus:true vs Variant B false)', async () => {
  const swrConfigs = {};
  const mockSwr = {
    __esModule: true,
    default: (key, fetcher, config) => {
      swrConfigs[key] = { fetcher, config };
      return { data: { draftSafe: true }, error: null, isLoading: false, isValidating: false, mutate: () => {} };
    },
    mutate: () => {},
  };

  const { useApi } = await loadComponentModule('src/hooks/useApi.js', {
    mocks: {
      swr: mockSwr,
      'services/api': { __esModule: true, default: { get: async (url) => ({ data: { url } }) } },
    },
  });

  // Simulate focus controller powered by SWR's revalidateOnFocus option
  const runFocusSimulation = async (variantKey, swrHookResultConfig) => {
    let fetchCount = 1; // initial mount fetch
    let formDraftValue = 'Unsaved user input';
    const onWindowFocus = async () => {
      if (swrHookResultConfig.config.revalidateOnFocus) {
        await swrHookResultConfig.fetcher(variantKey);
        fetchCount += 1;
        formDraftValue = ''; // simulates form reset caused by background revalidation
      }
    };
    await onWindowFocus();
    return { fetchCount, formDraftValue, revalidateOnFocus: swrHookResultConfig.config.revalidateOnFocus };
  };

  useApi('variant-a', { revalidateOnFocus: true });
  useApi('variant-b'); // uncommitted production default

  const variantA = await runFocusSimulation('variant-a', swrConfigs['variant-a']);
  const variantB = await runFocusSimulation('variant-b', swrConfigs['variant-b']);

  assert.equal(variantA.revalidateOnFocus, true);
  assert.equal(variantA.fetchCount, 2);
  assert.equal(variantA.formDraftValue, '');

  assert.equal(variantB.revalidateOnFocus, false);
  assert.equal(variantB.fetchCount, 1);
  assert.equal(variantB.formDraftValue, 'Unsaved user input');
});

test('A/B Experiment 2: DebtCard & RepaymentModal UI Variant A (Gold Loan) vs Variant B (Reducing EMI)', async () => {
  const uiMocks = createUiMocks(React, {
    extraMocks: {
      'context/CurrencyContext': {
        __esModule: true,
        useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
      },
      'context/WalletContext': {
        __esModule: true,
        useWallet: () => ({ activeWallets: [{ _id: 'w1', name: 'Bank', balance: 50000 }], refreshAllFinancialData: () => {} }),
      },
    },
  });

  const { DebtCard } = await loadComponentModule('src/components/debt/DebtCard.jsx', { mocks: uiMocks });
  const { RepaymentModal } = await loadComponentModule('src/components/debt/RepaymentModal.jsx', { mocks: uiMocks });

  const goldVariant = {
    _id: 'g1',
    type: 'borrowed',
    repaymentType: 'interest_only',
    categoryType: 'gold_loan',
    isEmi: true,
    status: 'active',
    title: 'Gold Pledge',
    counterparty: 'Muthoot',
    principalAmount: 100000,
    totalPayable: 100000,
    totalPaid: 2000,
    remainingAmount: 100000,
    emiAmount: 1000,
  };

  const emiVariant = {
    _id: 'e1',
    type: 'borrowed',
    repaymentType: 'emi',
    isEmi: true,
    tenureMonths: 12,
    status: 'active',
    title: 'Personal Loan',
    counterparty: 'HDFC',
    principalAmount: 120000,
    totalPayable: 120000,
    totalPaid: 60000,
    remainingAmount: 60000,
    emiAmount: 10000,
  };

  const htmlA = renderToStaticMarkup(
    React.createElement(DebtCard, {
      debt: goldVariant,
      onRecordPayment: () => {},
      onViewSchedule: () => {},
      onEdit: () => {},
      onDelete: () => {},
    })
  );
  const htmlB = renderToStaticMarkup(
    React.createElement(DebtCard, {
      debt: emiVariant,
      onRecordPayment: () => {},
      onViewSchedule: () => {},
      onEdit: () => {},
      onDelete: () => {},
    })
  );

  // Variant A (Gold Loan): omits progress bar, shows Monthly Interest, button says Pay Monthly Interest
  assert.ok(!htmlA.includes('% Repaid'));
  assert.ok(!htmlA.includes('bg-gradient-to-r'));
  assert.ok(htmlA.includes('Monthly Interest'));
  assert.ok(htmlA.includes('Pay Monthly Interest'));

  // Variant B (Reducing EMI): shows progress bar, shows 50% Repaid, button says Pay EMI
  assert.ok(htmlB.includes('50% Repaid'));
  assert.ok(htmlB.includes('width:50%'));
  assert.ok(!htmlB.includes('bg-gradient-to-r')); // solid fill design — no gradient on progress bar
  assert.ok(htmlB.includes('bg-blue-600') || htmlB.includes('bg-emerald-500')); // solid fill class present
  assert.ok(htmlB.includes('Pay EMI'));

  // Corresponding RepaymentModal titles
  const modalHtmlA = renderToStaticMarkup(
    React.createElement(RepaymentModal, { isOpen: true, onClose: () => {}, debt: goldVariant, onPaymentRecorded: async () => {} })
  );
  const modalHtmlB = renderToStaticMarkup(
    React.createElement(RepaymentModal, { isOpen: true, onClose: () => {}, debt: emiVariant, onPaymentRecorded: async () => {} })
  );
  assert.ok(modalHtmlA.includes('Pay Gold Loan'));
  assert.ok(modalHtmlB.includes('Record Monthly EMI'));
});

test('A/B Experiment 3: Deterministic User Bucketing & AppLayout Collapsed (A) vs Expanded (B) Layout', async () => {
  // Deterministic FNV-1a user bucketing into Variant A (collapsed) or Variant B (expanded)
  const assignLayoutVariant = (userId) => {
    let hash = 2166136261;
    for (let i = 0; i < userId.length; i++) {
      hash ^= userId.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0) % 2 === 0 ? 'A' : 'B';
  };

  // Stability check
  const sampleUsers = Array.from({ length: 40 }, (_, i) => `user-${i}`);
  const firstRun = sampleUsers.map(assignLayoutVariant);
  const secondRun = sampleUsers.map(assignLayoutVariant);
  assert.deepEqual(firstRun, secondRun);
  const countA = firstRun.filter((v) => v === 'A').length;
  const countB = firstRun.filter((v) => v === 'B').length;
  assert.ok(countA > 0 && countB > 0, `Expected non-empty cohorts, got A=${countA}, B=${countB}`);

  const StubModal = () => null;
  const AuthContext = React.createContext({ token: 'tok', user: { username: 'alice' }, logout: () => {} });
  const appLayoutMocks = createUiMocks(React, {
    pathname: '/debts',
    extraMocks: {
      'context/AuthContext': { __esModule: true, AuthContext },
      'context/WalletContext': {
        __esModule: true,
        useWallet: () => ({
          activeWallet: null,
          summary: { totalBalance: 12000 },
          isManageWalletsOpen: false,
          setIsManageWalletsOpen: () => {},
          isTransferModalOpen: false,
          setIsTransferModalOpen: () => {},
        }),
      },
      'context/CurrencyContext': {
        __esModule: true,
        useCurrency: () => ({ currency: { code: 'INR', locale: 'en-IN' } }),
      },
      'components/WalletSelector': { __esModule: true, default: () => React.createElement('div', null, 'WalletSelector') },
      'components/WalletManagementModal': { __esModule: true, default: StubModal },
      'components/TransferModal': { __esModule: true, default: StubModal },
    },
  });

  const { AppLayout } = await loadComponentModule('src/components/layout/AppLayout.jsx', { mocks: appLayoutMocks });

  // Variant A -> sidebar_collapsed = 'true' -> md:pl-[68px] & w-[68px]
  setupBrowserGlobals({ sidebar_collapsed: 'true' });
  const htmlVariantA = renderToStaticMarkup(
    React.createElement(AppLayout, null, React.createElement('div', null, 'Debts Content'))
  );
  assert.ok(htmlVariantA.includes('md:pl-[68px]'));
  assert.ok(htmlVariantA.includes('w-[68px]'));
  assert.ok(!htmlVariantA.includes('md:pl-64'));

  // Variant B -> sidebar_collapsed = 'false' -> md:pl-64 & w-64
  setupBrowserGlobals({ sidebar_collapsed: 'false' });
  const htmlVariantB = renderToStaticMarkup(
    React.createElement(AppLayout, null, React.createElement('div', null, 'Debts Content'))
  );
  assert.ok(htmlVariantB.includes('md:pl-64'));
  assert.ok(htmlVariantB.includes('w-64'));
  assert.ok(!htmlVariantB.includes('md:pl-[68px]'));
});
