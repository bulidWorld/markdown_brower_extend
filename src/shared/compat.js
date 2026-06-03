// executeScript compatibility wrapper for Manifest V2 and V3.
// In MV3, browser.tabs.executeScript is replaced by browser.scripting.executeScript
// and string code injection is blocked by extension CSP. Use { func, args }
// for executable snippets.
async function compatExecuteScript(tabId, details) {
  // MV3: use scripting.executeScript
  if (browser.scripting && browser.scripting.executeScript) {
    const target = { tabId };
    const injectOpts = { target, world: 'ISOLATED' };
    const mapResults = (results, label) => {
      let firstError = null;
      const mapped = results.map(r => {
        if (r.error) {
          firstError = firstError || r.error;
          console.error('[compat] Injection error for', label, ':', r.error);
        }
        return r.result;
      });
      if (firstError) {
        console.warn('[compat] Injection had errors for', label, ':', firstError);
      }
      console.log('[compat] MV3 injection done for', label, 'results:', mapped.length, 'first result type:', typeof mapped[0]);
      return mapped;
    };

    if (details.file) {
      console.log('[compat] MV3 injecting file:', details.file, 'into tab', tabId);
      const results = await browser.scripting.executeScript({
        ...injectOpts,
        files: [details.file]
      });

      return mapResults(results, details.file);

    } else if (details.func) {
      const label = details.func.name || '<anonymous function>';
      console.log('[compat] MV3 injecting function:', label, 'into tab', tabId);
      const results = await browser.scripting.executeScript({
        ...injectOpts,
        func: details.func,
        args: details.args || []
      });

      return mapResults(results, label);
    } else if (details.code) {
      throw new Error('compatExecuteScript: MV3 does not support string code injection; pass func/args instead');
    }
    throw new Error('compatExecuteScript: file or func required');
  }
  // MV2 fallback
  if (details.func) {
    const args = (details.args || []).map(arg => JSON.stringify(arg)).join(',');
    details = { code: `(${details.func})(${args});` };
  }
  console.log('[compat] MV2 fallback: browser.tabs.executeScript');
  return browser.tabs.executeScript(tabId, details);
}
