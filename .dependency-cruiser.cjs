const fs = require('node:fs')
const path = require('node:path')
const yaml = require('yaml')

const arch = yaml.parse(fs.readFileSync(path.resolve(__dirname, 'architecture.yml'), 'utf8'))

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// Convert a simple glob (**, *) to an anchored regex.
function globToRegex(glob) {
  const escaped = glob
    .replace(/\*\*\//g, '__GLOBSTAR_SLASH__')
    .replace(/\*\*/g, '__GLOBSTAR__')
    .replace(/\*/g, '__STAR__')
    .replace(/[.+^${}()|[\]\\]/g, '\\$&')
    .replace(/__GLOBSTAR_SLASH__/g, '.*')
    .replace(/__GLOBSTAR__/g, '.+')
    .replace(/__STAR__/g, '[^/]+')
  return `^${escaped}$`
}

const anyOf = (globs) => globs.map(globToRegex).join('|')

const root = escapeRegex(arch.frontend.root)
const layers = arch.frontend.fsd_layers

const upwardRules = layers.slice(0, -1).map((layer, idx) => {
  const higher = layers.slice(idx + 1)
  return {
    name: `fsd-no-upward-${layer}`,
    severity: 'error',
    comment: `FSD layer '${layer}' must not import from higher layers [${higher.join(', ')}]`,
    from: { path: `^${root}/${layer}/` },
    to: { path: `^${root}/(?:${higher.join('|')})/` },
  }
})

const crossSliceRules = arch.frontend.cross_slice_isolated_layers.map((layer) => ({
  name: `fsd-no-cross-slice-${layer}`,
  severity: 'error',
  comment: `Sibling slices inside '${layer}/' must not import each other`,
  from: { path: `^${root}/(${layer}/[^/]+)/` },
  to: { path: `^${root}/${layer}/`, pathNot: `^${root}/$1/` },
}))

const slicedLayers = arch.frontend.sliced_layers.join('|')
const publicApiRule = {
  name: 'fsd-public-api-only',
  severity: 'error',
  comment:
    'A slice (entities/features/widgets/pages) is imported from outside only through its index.ts',
  from: { path: `^${root}/`, pathNot: `^${root}/(?:${slicedLayers})/([^/]+)/` },
  to: {
    path: `^${root}/(?:${slicedLayers})/[^/]+/`,
    pathNot: [`^${root}/(?:${slicedLayers})/[^/]+/index\\.ts$`, '/testing\\.ts$'],
  },
}
// Same rule for a slice reached from another slice (a higher layer importing a lower slice).
const publicApiSliceRule = {
  name: 'fsd-public-api-only-from-slice',
  severity: 'error',
  comment: 'Another slice is imported only through its index.ts',
  from: { path: `^${root}/((?:${slicedLayers})/[^/]+)/` },
  to: {
    path: `^${root}/(?:${slicedLayers})/[^/]+/`,
    pathNot: [`^${root}/$1/`, `^${root}/(?:${slicedLayers})/[^/]+/index\\.ts$`, '/testing\\.ts$'],
  },
}
// A slice's testing.ts helpers are for test files only.
const testingHelperRule = {
  name: 'fsd-testing-helpers-from-tests-only',
  severity: 'error',
  comment: "A slice's testing.ts may be imported only by *.test.ts(x) files",
  from: {
    path: `^${root}/`,
    pathNot: ['\\.test\\.tsx?$', `^${root}/(?:${slicedLayers})/[^/]+/testing\\.ts$`],
  },
  to: { path: `^${root}/(?:${slicedLayers})/[^/]+/testing\\.ts$` },
}

const workspaceDepRules = Object.entries(arch.allowed_workspace_deps).flatMap(([app, allowed]) => {
  const all = arch.workspace_packages
  const forbidden = all.filter((p) => p !== app && !allowed.includes(p))
  return [
    {
      name: `workspace-deps-${app.replace('/', '-')}`,
      severity: 'error',
      comment: `${app} may only import workspace code from [${allowed.join(', ')}]`,
      from: { path: `^${escapeRegex(app)}/` },
      to: { path: `^(?:${forbidden.map(escapeRegex).join('|')})/` },
    },
  ]
})

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies are forbidden across the whole repository',
      from: {},
      to: { circular: true },
    },
    {
      name: 'ring0-no-outward-deps',
      severity: 'error',
      comment: 'Ring 0 (contracts, core) must never depend on apps',
      from: { path: `^(?:${arch.rings.ring0.map(escapeRegex).join('|')})/` },
      to: {
        path: `^(?:${arch.workspace_packages
          .filter((p) => !arch.rings.ring0.includes(p))
          .map(escapeRegex)
          .join('|')})/`,
      },
    },
    {
      name: 'contracts-no-core-dep',
      severity: 'error',
      comment: 'packages/contracts is the innermost package and cannot import packages/core',
      from: { path: '^packages/contracts/' },
      to: { path: '^packages/core/' },
    },
    {
      name: 'pure-no-io-imports',
      severity: 'error',
      comment: 'Pure packages must not import I/O, Node/Bun, React, Hono or any other npm package',
      from: { path: anyOf(arch.pure_globs), pathNot: '\\.test\\.ts$' },
      to: { path: '^node:|^bun(?::|$)|node_modules/' },
    },
    {
      name: 'pure-no-node-builtins',
      severity: 'error',
      comment: 'Pure packages must not import any Node built-in (fs, path, crypto, ...)',
      from: { path: anyOf(arch.pure_globs), pathNot: '\\.test\\.ts$' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'react-only-in-web',
      severity: 'error',
      comment: 'Only apps/web may import react',
      from: { pathNot: '^apps/web/src/' },
      to: { path: 'node_modules/(?:react|react-dom)(?:/|$)' },
    },
    {
      name: 'hono-adapter-only',
      severity: 'error',
      comment: 'Only apps/api may import hono',
      from: { pathNot: anyOf(arch.hono_allowed_globs) },
      to: { path: 'node_modules/hono(?:/|$)' },
    },
    {
      name: 'bun-runtime-adapter-only',
      severity: 'error',
      comment: 'Only the api entrypoint may import bun:* modules',
      from: { pathNot: anyOf(arch.bun_runtime_allowed_globs) },
      to: { path: '^bun(?::|$)' },
    },
    {
      name: 'ui-icons-standalone',
      severity: 'error',
      comment: 'packages/ui-icons is a leaf UI package: it imports no other workspace code',
      from: { path: '^packages/ui-icons/src/' },
      to: {
        path: `^(?:${arch.workspace_packages
          .filter((p) => p !== 'packages/ui-icons')
          .map(escapeRegex)
          .join('|')})/`,
      },
    },
    ...workspaceDepRules,
    ...upwardRules,
    ...crossSliceRules,
    publicApiRule,
    publicApiSliceRule,
    testingHelperRule,
    {
      name: 'instrument-no-editor-score',
      severity: 'error',
      comment:
        'Instrument draft entity and FullPiano widget must never import entities/score directly',
      from: { path: `^${root}/(?:entities/instrument-draft|widgets/full-piano)/` },
      to: { path: `^${root}/entities/score(?:/|$)` },
    },
    {
      name: 'instrument-features-allowlist',
      severity: 'error',
      comment:
        'Instrument draft entity and FullPiano widget may import from features/ ONLY features/score-bridge (prevents transitive clobbering of entities/score)',
      from: { path: `^${root}/(?:entities/instrument-draft|widgets/full-piano)/` },
      to: {
        path: `^${root}/features/`,
        pathNot: `^${root}/features/score-bridge(?:/|$)`,
      },
    },
  ],
  options: {
    tsPreCompilationDeps: true,
    parser: 'swc',
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(?:^|/)(?:dist|dist-types)/' },
    tsConfig: { fileName: 'apps/web/tsconfig.json' },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'types', 'default'],
      extensions: ['.ts', '.tsx', '.js', '.json'],
    },
  },
}
