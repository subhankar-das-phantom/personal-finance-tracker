import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import * as esbuild from 'esbuild';
import * as LucideReal from 'lucide-react';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const FRONTEND_ROOT = path.resolve(__dirname, '../..');
const requireFromFrontend = createRequire(path.join(FRONTEND_ROOT, 'package.json'));

let mockRegistrySeq = 0;

/**
 * Normalize import path keys so mocks can be specified by substring or suffix
 * (e.g. 'services/api', 'swr', 'framer-motion', 'CurrencyContext').
 */
export async function loadComponentModule(relativeEntryPath, { mocks = {}, reactImpl = null } = {}) {
  const absEntry = path.resolve(FRONTEND_ROOT, relativeEntryPath);
  const registryKey = `__mock_reg_${++mockRegistrySeq}`;
  globalThis[registryKey] = mocks;

  const plugin = {
    name: 'test-module-mocker',
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        // Exact match first
        if (Object.prototype.hasOwnProperty.call(mocks, args.path)) {
          return { path: args.path, namespace: 'test-mock' };
        }
        const resolvedPosix = args.path.startsWith('.') && args.resolveDir
          ? path.resolve(args.resolveDir, args.path).replace(/\\/g, '/')
          : args.path;
        // Suffix/basename match for relative imports like '../services/api' or './api'
        for (const key of Object.keys(mocks)) {
          const normKey = key.replace(/\\/g, '/');
          if (
            args.path === key ||
            args.path.endsWith('/' + normKey) ||
            resolvedPosix.endsWith('/' + normKey) ||
            resolvedPosix.endsWith('/' + normKey + '.js') ||
            resolvedPosix.endsWith('/' + normKey + '.jsx')
          ) {
            return { path: key, namespace: 'test-mock' };
          }
        }
        if (reactImpl && (args.path === 'react' || args.path === 'react/jsx-runtime' || args.path === 'react/jsx-dev-runtime')) {
          return { path: args.path, namespace: 'test-react-shim' };
        }
        if (!args.path.startsWith('.') && !path.isAbsolute(args.path)) {
          // Externalize node_modules packages like react, react-dom/server when not mocked
          return { path: args.path, external: true };
        }
        return null;
      });

      build.onLoad({ filter: /.*/, namespace: 'test-mock' }, (args) => {
        const mockVal = mocks[args.path];
        const ref = `globalThis[${JSON.stringify(registryKey)}][${JSON.stringify(args.path)}]`;
        const lines = [`const __m = ${ref};`];
        if (mockVal && typeof mockVal === 'object') {
          const hasDefault = Object.prototype.hasOwnProperty.call(mockVal, 'default');
          lines.push(`export default ${hasDefault ? '__m.default' : '__m'};`);
          for (const k of Object.keys(mockVal)) {
            if (k === 'default' || k === '__esModule' || !/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k)) continue;
            lines.push(`export const ${k} = __m[${JSON.stringify(k)}];`);
          }
        } else {
          lines.push(`export default __m;`);
        }
        return {
          contents: lines.join('\n'),
          loader: 'js',
        };
      });

      build.onLoad({ filter: /.*/, namespace: 'test-react-shim' }, (args) => {
        const ref = `globalThis[${JSON.stringify(registryKey)}].__REACT_IMPL__`;
        if (args.path === 'react') {
          const keys = Object.keys(reactImpl).filter((k) => k !== 'default' && /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k));
          const lines = [`const __R = ${ref};`, `export default __R;`];
          for (const k of keys) {
            lines.push(`export const ${k} = __R[${JSON.stringify(k)}];`);
          }
          return { contents: lines.join('\n'), loader: 'js' };
        }
        return {
          contents: `
            const R = ${ref};
            export const jsx = (type, props, key) => R.createElement(type, key !== undefined ? { ...props, key } : props);
            export const jsxs = jsx;
            export const jsxDEV = jsx;
            export const Fragment = R.Fragment;
          `,
          loader: 'js',
        };
      });
    },
  };

  if (reactImpl) {
    mocks.__REACT_IMPL__ = reactImpl;
  }

  const result = await esbuild.build({
    entryPoints: [absEntry],
    bundle: true,
    write: false,
    format: 'cjs',
    platform: 'node',
    jsx: reactImpl ? 'transform' : 'automatic',
    jsxFactory: reactImpl ? 'React.createElement' : undefined,
    jsxFragment: reactImpl ? 'React.Fragment' : undefined,
    // Inject React into every module's scope when using classic JSX transform
    // so files that omit `import React` (automatic JSX) still compile cleanly.
    banner: reactImpl
      ? { js: 'const React = require("react");' }
      : undefined,
    plugins: [plugin],
    logLevel: 'silent',
  });

  const code = result.outputFiles[0].text;
  const mod = { exports: {} };
  const customRequire = (id) => {
    if (reactImpl && id === 'react') return reactImpl;
    return requireFromFrontend(id);
  };

  const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', code);
  fn(customRequire, mod, mod.exports, absEntry, path.dirname(absEntry));
  return mod.exports;
}

/**
 * Standard lightweight UI library mocks (framer-motion, lucide-react, react-router-dom)
 * suitable for both react-dom/server and React hook harness tests.
 */
export function createUiMocks(RealReact, overrides = {}) {
  const createIcon = (name) => {
    const IconComp = ({ className = '', ...rest }) =>
      RealReact.createElement('svg', { 'data-icon': name, className, ...rest });
    IconComp.displayName = name;
    return IconComp;
  };

  const lucideObj = { __esModule: true };
  for (const key of Object.keys(LucideReal)) {
    if (/^[A-Z]/.test(key)) {
      lucideObj[key] = createIcon(key);
    }
  }

  const motionTags = ['div', 'span', 'button', 'a', 'p', 'section', 'header', 'aside', 'nav', 'form', 'input', 'label', 'ul', 'li', 'h1', 'h2', 'h3', 'tr', 'td'];
  const motionObj = {};
  for (const tag of motionTags) {
    motionObj[tag] = ({ children, initial, animate, exit, transition, whileTap, layoutId, ...rest }) =>
      RealReact.createElement(tag, rest, children);
  }

  const framerMotion = {
    __esModule: true,
    motion: motionObj,
    AnimatePresence: ({ children }) => RealReact.createElement(RealReact.Fragment, null, children),
  };

  const pathname = overrides.pathname || '/';
  const routerDom = {
    __esModule: true,
    Link: ({ to, children, ...rest }) => RealReact.createElement('a', { href: to, ...rest }, children),
    NavLink: ({ to, children, className, ...rest }) => {
      const resolvedClass = typeof className === 'function' ? className({ isActive: pathname === to }) : className;
      return RealReact.createElement('a', { href: to, className: resolvedClass, ...rest }, children);
    },
    useLocation: () => ({ pathname }),
    HashRouter: ({ children }) => RealReact.createElement(RealReact.Fragment, null, children),
    Route: () => null,
    Routes: ({ children }) => RealReact.createElement(RealReact.Fragment, null, children),
  };

  return {
    'framer-motion': framerMotion,
    'lucide-react': lucideObj,
    'react-router-dom': routerDom,
    ...overrides.extraMocks,
  };
}

/**
 * Minimal deterministic React hook runtime for mounting real components in Node tests,
 * driving state updates, running useEffects, and testing async race conditions.
 */
export function createReactHarness() {
  const FRAGMENT = Symbol.for('react.fragment');
  const instances = new Map();
  let currentPath = null;
  let hookIndex = 0;
  let pendingEffects = [];

  function depsEqual(prev, next) {
    if (!prev || !next) return false;
    if (prev.length !== next.length) return false;
    for (let i = 0; i < prev.length; i++) {
      if (!Object.is(prev[i], next[i])) return false;
    }
    return true;
  }

  function getSlot(initialFactory) {
    const inst = instances.get(currentPath);
    const idx = hookIndex++;
    if (idx >= inst.hooks.length) {
      inst.hooks[idx] = initialFactory();
    }
    return { inst, idx, slot: inst.hooks[idx] };
  }

  function createContext(defaultValue) {
    const ctx = { _currentValue: defaultValue };
    ctx.Provider = ({ value, children }) => {
      ctx._currentValue = value;
      return children;
    };
    ctx.Provider._isContextProvider = true;
    ctx.Provider._ctx = ctx;
    return ctx;
  }

  function useContext(ctx) {
    return ctx._currentValue;
  }

  function useState(initial) {
    const { inst, slot } = getSlot(() => ({
      kind: 'state',
      value: typeof initial === 'function' ? initial() : initial,
    }));
    const setState = (updater) => {
      const next = typeof updater === 'function' ? updater(slot.value) : updater;
      if (!Object.is(next, slot.value)) {
        slot.value = next;
        inst.dirty = true;
      }
    };
    return [slot.value, setState];
  }

  function useRef(initial) {
    const { slot } = getSlot(() => ({ kind: 'ref', ref: { current: initial } }));
    return slot.ref;
  }

  function useMemo(factory, deps) {
    const { slot } = getSlot(() => ({ kind: 'memo', value: undefined, deps: undefined, initialized: false }));
    if (!slot.initialized || !depsEqual(slot.deps, deps)) {
      slot.value = factory();
      slot.deps = deps;
      slot.initialized = true;
    }
    return slot.value;
  }

  function useCallback(fn, deps) {
    return useMemo(() => fn, deps);
  }

  function useEffect(effect, deps) {
    const { slot } = getSlot(() => ({ kind: 'effect', deps: undefined, cleanup: null, initialized: false }));
    if (!slot.initialized || deps === undefined || !depsEqual(slot.deps, deps)) {
      slot.deps = deps;
      slot.initialized = true;
      pendingEffects.push({ slot, effect });
    }
  }

  function createElement(type, props, ...children) {
    const flatChildren = children.length === 0 ? undefined : children.length === 1 ? children[0] : children;
    const mergedProps = props ? { ...props } : {};
    if (flatChildren !== undefined && mergedProps.children === undefined) {
      mergedProps.children = flatChildren;
    }
    return { type, props: mergedProps };
  }

  let _useIdCounter = 0;
  function useId() {
    // In SSR/static test context, return a stable deterministic id
    return `r-${++_useIdCounter}`;
  }

  const ReactImpl = {
    Fragment: FRAGMENT,
    createElement,
    createContext,
    useContext,
    useState,
    useRef,
    useMemo,
    useCallback,
    useEffect,
    useId,
  };
  ReactImpl.default = ReactImpl;

  function renderNode(node, pathKey = 'root') {
    if (node == null || typeof node === 'boolean' || typeof node === 'string' || typeof node === 'number') {
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((child, i) => renderNode(child, `${pathKey}[${i}]`));
    }
    if (typeof node.type === 'function') {
      if (node.type._isContextProvider) {
        const ctx = node.type._ctx;
        const prevVal = ctx._currentValue;
        ctx._currentValue = node.props?.value;
        try {
          return renderNode(node.props?.children, `${pathKey}>ctx`);
        } finally {
          ctx._currentValue = prevVal;
        }
      }
      if (!instances.has(pathKey)) {
        instances.set(pathKey, { hooks: [], dirty: false });
      }
      const prevPath = currentPath;
      const prevIdx = hookIndex;
      currentPath = pathKey;
      hookIndex = 0;
      const out = node.type(node.props || {});
      currentPath = prevPath;
      hookIndex = prevIdx;
      return renderNode(out, `${pathKey}>fn`);
    }
    if (node.type === FRAGMENT) {
      return { ...node, props: { ...node.props, children: renderNode(node.props?.children, `${pathKey}>frag`) } };
    }
    if (node.props && node.props.children !== undefined) {
      return {
        ...node,
        props: {
          ...node.props,
          children: renderNode(node.props.children, `${pathKey}>${String(node.type)}`),
        },
      };
    }
    return node;
  }

  function flushEffects() {
    const toRun = pendingEffects.splice(0, pendingEffects.length);
    for (const item of toRun) {
      if (typeof item.slot.cleanup === 'function') {
        try {
          item.slot.cleanup();
        } catch {
          // ignore cleanup errors in test harness
        }
      }
      const cleanup = item.effect();
      item.slot.cleanup = typeof cleanup === 'function' ? cleanup : null;
    }
  }

  function mount(Component, initialProps = {}) {
    let currentProps = initialProps;
    let tree = null;

    const renderCycle = () => {
      for (let pass = 0; pass < 10; pass++) {
        tree = renderNode(createElement(Component, currentProps), 'root');
        if (pendingEffects.length > 0) {
          flushEffects();
        }
        const anyDirty = Array.from(instances.values()).some((inst) => {
          const d = inst.dirty;
          inst.dirty = false;
          return d;
        });
        if (!anyDirty && pendingEffects.length === 0) break;
      }
      return tree;
    };

    renderCycle();

    const _findAll = (predicate, node, acc) => {
      if (!node || typeof node !== 'object') return acc;
      if (Array.isArray(node)) {
        for (const item of node) _findAll(predicate, item, acc);
        return acc;
      }
      if (predicate(node)) acc.push(node);
      if (node.props?.children !== undefined) {
        _findAll(predicate, node.props.children, acc);
      }
      return acc;
    };
    const findAll = (predicate, node = tree, acc = []) => _findAll(predicate, node, acc);

    const getText = (node) => {
      if (node == null || typeof node === 'boolean') return '';
      if (typeof node === 'string' || typeof node === 'number') return String(node);
      if (Array.isArray(node)) return node.map(getText).join('');
      if (typeof node === 'object' && node.props?.children !== undefined) {
        return getText(node.props.children);
      }
      return '';
    };

    return {
      getTree: () => tree,
      rerender: (nextProps = currentProps) => {
        currentProps = nextProps;
        return renderCycle();
      },
      flush: () => renderCycle(),
      unmount: () => {
        for (const inst of instances.values()) {
          for (const h of inst.hooks) {
            if (h.kind === 'effect' && typeof h.cleanup === 'function') {
              h.cleanup();
            }
          }
        }
        instances.clear();
      },
      findAll,
      getText,
    };
  }

  return { ReactImpl, mount };
}
