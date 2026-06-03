try {
  importScripts(
    '../browser-polyfill.min.js',
    '../shared/compat.js',
    'apache-mime-types.js',
    'moment.min.js',
    'turndown.js',
    'turndown-plugin-gfm.js',
    'Readability.js',
    '../shared/context-menus.js',
    '../shared/default-options.js',
    'background.js'
  );
} catch (e) {
  console.error('Failed to import background scripts:', e);
}
