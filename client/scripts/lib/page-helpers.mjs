/**
 * Small helpers on top of the CDP page from browser-check.mjs, shared by
 * the browser test scripts.
 */
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export function createHelpers(page) {
  const js = (expr) => page.evaluate(expr);

  async function waitFor(expr, timeout = 10000) {
    const end = Date.now() + timeout;
    while (Date.now() < end) {
      try {
        if (await js(`Boolean(${expr})`)) return true;
      } catch {
        /* page navigating */
      }
      await sleep(100);
    }
    return false;
  }

  /** Set a React-controlled input/textarea value and fire the events React listens to. */
  async function type(selector, value, { blur = true } = {}) {
    if (!(await waitFor(`document.querySelector(${JSON.stringify(selector)})`))) {
      throw new Error(`element not found: ${selector}`);
    }
    await js(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
      el.focus(); setter.call(el, ${JSON.stringify(value)});
      el.dispatchEvent(new Event('input', { bubbles: true }));
      ${blur ? "el.dispatchEvent(new Event('blur', { bubbles: true })); el.blur();" : ''}
    })()`);
  }

  async function click(selector) {
    if (!(await waitFor(`document.querySelector(${JSON.stringify(selector)})`))) {
      throw new Error(`element not found: ${selector}`);
    }
    await js(`document.querySelector(${JSON.stringify(selector)}).click()`);
  }

  /** Click the first element matching `selector` whose trimmed text equals `label`. */
  async function clickText(selector, label) {
    const expr = `[...document.querySelectorAll(${JSON.stringify(selector)})].find(e => e.textContent.trim() === ${JSON.stringify(label)})`;
    if (!(await waitFor(expr))) throw new Error(`no ${selector} with text "${label}"`);
    await js(`${expr}.click()`);
  }

  /** Attach a file from disk to <input type=file> (the browser fires change). */
  async function setFile(selector, filePath) {
    // Pages are lazy-loaded: wait for the input to exist first.
    if (!(await waitFor(`document.querySelector(${JSON.stringify(selector)})`))) {
      throw new Error(`file input not found: ${selector}`);
    }
    const { root } = await page.send('DOM.getDocument', { depth: 1 });
    const { nodeId } = await page.send('DOM.querySelector', { nodeId: root.nodeId, selector });
    if (!nodeId) throw new Error(`file input not found: ${selector}`);
    await page.send('DOM.setFileInputFiles', { nodeId, files: [filePath] });
  }

  async function key(k) {
    const codes = { Tab: 9, Escape: 27, Enter: 13 };
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyDown',
      key: k,
      code: k,
      windowsVirtualKeyCode: codes[k] ?? 0,
    });
    await page.send('Input.dispatchKeyEvent', {
      type: 'keyUp',
      key: k,
      code: k,
      windowsVirtualKeyCode: codes[k] ?? 0,
    });
  }

  /** Authenticated API call from inside the page (uses the stored token). */
  const apiGet = (path) =>
    js(`fetch('/api${path}', { headers: { Authorization: 'Bearer ' + localStorage.getItem('civictrack.token') } })
          .then(async r => ({ status: r.status, body: await r.json() }))`);

  const text = () => js('document.body.innerText');
  const path = () => js('location.pathname + location.search');

  return { js, waitFor, type, click, clickText, setFile, key, apiGet, text, path };
}
