function notifyExtension() {
    // send a message that the content should be clipped
    browser.runtime.sendMessage({ type: "clip", dom: content});
}

function getHTMLOfDocument() {
    console.log('[contentScript] getHTMLOfDocument start');
    if (!document.documentElement) {
        throw new Error('Document element is not available');
    }

    if (!document.head) {
        console.log('[contentScript] No head element, creating one');
        let headEl = document.createElement('head');
        document.documentElement.insertBefore(headEl, document.documentElement.firstChild);
    }

    // make sure a title tag exists so that pageTitle is not empty and
    // a filename can be genarated.
    if (document.head.getElementsByTagName('title').length == 0) {
        console.log('[contentScript] No title tag, creating one');
        let titleEl = document.createElement('title');
        // prepate a good default text (the text displayed in the window title)
        titleEl.innerText = document.title;
        document.head.append(titleEl);
    }

    // if the document doesn't have a "base" element make one
    // this allows the DOM parser in future steps to fix relative uris

    let baseEls = document.head.getElementsByTagName('base');
    let baseEl;

    if (baseEls.length > 0) {
        baseEl = baseEls[0];
        console.log('[contentScript] Using existing base element, href=' + baseEl.getAttribute('href'));
    } else {
        console.log('[contentScript] Creating base element');
        baseEl = document.createElement('base');
        document.head.append(baseEl);
    }

    // make sure the 'base' element always has a good 'href`
    // attribute so that the DOMParser generates usable
    // baseURI and documentURI properties when used in the
    // background context.

    let href = baseEl.getAttribute('href');

    if (!href || !href.startsWith(window.location.origin)) {
        console.log('[contentScript] Fixing base href from "' + href + '" to "' + window.location.href + '"');
        baseEl.setAttribute('href', window.location.href);
    }

    // remove the hidden content from the page
    console.log('[contentScript] Calling removeHiddenNodes...');
    if (document.body) {
        removeHiddenNodes(document.body);
    } else {
        console.warn('[contentScript] No body element, skipping hidden node removal');
    }
    console.log('[contentScript] removeHiddenNodes done');

    // get the content of the page as a string
    var html = document.documentElement.outerHTML;
    console.log('[contentScript] getHTMLOfDocument done, html length=' + html.length);
    return html;
}

// code taken from here: https://www.reddit.com/r/javascript/comments/27bcao/anyone_have_a_method_for_finding_all_the_hidden/
function removeHiddenNodes(root) {
    console.log('[contentScript] removeHiddenNodes start, root nodeName=' + (root ? root.nodeName : 'null'));
    if (!root) {
        return root;
    }

    let nodeIterator, node,i = 0;

    nodeIterator = document.createNodeIterator(root, NodeFilter.SHOW_ELEMENT, function(node) {
      if (node === root) {
        return NodeFilter.FILTER_SKIP;
      }
      let nodeName = node.nodeName.toLowerCase();
      if (nodeName === "script" || nodeName === "style" || nodeName === "noscript" || nodeName === "math") {
        return NodeFilter.FILTER_REJECT;
      }
      if (node.offsetParent === void 0) {
        return NodeFilter.FILTER_ACCEPT;
      }
      let computedStyle = window.getComputedStyle(node, null);
      if (computedStyle.getPropertyValue("visibility") === "hidden" || computedStyle.getPropertyValue("display") === "none") {
        return NodeFilter.FILTER_ACCEPT;
      }
      return NodeFilter.FILTER_SKIP;
    });

    while ((node = nodeIterator.nextNode()) && ++i) {
      if (node.parentNode instanceof HTMLElement) {
        node.parentNode.removeChild(node);
      }
    }
    console.log('[contentScript] removeHiddenNodes done, removed ' + i + ' nodes');
    return root
  }

// code taken from here: https://stackoverflow.com/a/5084044/304786
function getHTMLOfSelection() {
    var range;
    if (document.selection && document.selection.createRange) {
        range = document.selection.createRange();
        return range.htmlText;
    } else if (window.getSelection) {
        var selection = window.getSelection();
        if (selection.rangeCount > 0) {
            let content = '';
            for (let i = 0; i < selection.rangeCount; i++) {
                range = selection.getRangeAt(0);
                var clonedSelection = range.cloneContents();
                var div = document.createElement('div');
                div.appendChild(clonedSelection);
                content += div.innerHTML;
            }
            return content;
        } else {
            return '';
        }
    } else {
        return '';
    }
}

function getSelectionAndDom() {
    console.log('[contentScript] getSelectionAndDom() called');
    console.log('[contentScript] document.readyState=' + document.readyState);
    console.log('[contentScript] document.documentElement exists=' + !!document.documentElement);
    console.log('[contentScript] document.body exists=' + !!document.body);

    var sel = '', dom = '', selError = null, domError = null;

    try {
        sel = getHTMLOfSelection();
        console.log('[contentScript] getHTMLOfSelection returned, length=' + (sel ? sel.length : 0));
    } catch(e) {
        console.error('[contentScript] getHTMLOfSelection error:', e.message, e.stack);
        selError = e.message;
        sel = '';
    }

    try {
        dom = getHTMLOfDocument();
        console.log('[contentScript] getHTMLOfDocument returned, length=' + (dom ? dom.length : 0));
    } catch(e) {
        console.error('[contentScript] getHTMLOfDocument error:', e.message, e.stack);
        domError = e.message;
        dom = '';
    }

    var result = {
        selection: sel,
        dom: dom,
        _debug: {
            readyState: document.readyState,
            hasDocEl: !!document.documentElement,
            hasBody: !!document.body,
            selError: selError,
            domError: domError,
            url: location.href
        }
    };
    console.log('[contentScript] getSelectionAndDom returning, domLength=' + result.dom.length + ', selLength=' + result.selection.length + ', errors=', {selError: selError, domError: domError});
    return result;
}

// This function must be called in a visible page, such as a browserAction popup
// or a content script. Calling it in a background page has no effect!
function copyToClipboard(text) {
    navigator.clipboard.writeText(text);
}

function downloadMarkdown(filename, text) {
    let datauri = `data:text/markdown;base64,${text}`;
    var link = document.createElement('a');
    link.download = filename;
    link.href = datauri;
    link.click();
}

function downloadImage(filename, url) {

    /* Link with a download attribute? CORS says no.
    var link = document.createElement('a');
    link.download = filename.substring(0, filename.lastIndexOf('.'));
    link.href = url;
    console.log(link);
    link.click();
    */

    /* Try via xhr? Blocked by CORS.
    var xhr = new XMLHttpRequest();
    xhr.open('GET', url, true);
    xhr.responseType = 'blob';
    xhr.onload = () => {
        console.log('onload!')
        var file = new Blob([xhr.response], {type: 'application/octet-stream'});
        var link = document.createElement('a');
        link.download = filename;//.substring(0, filename.lastIndexOf('.'));
        link.href = window.URL.createObjectURL(file);
        console.log(link);
        link.click();
    }
    xhr.send();
    */

    /* draw on canvas? Inscure operation
    let img = new Image();
    img.src = url;
    img.onload = () => {
        let canvas = document.createElement("canvas");
        let ctx = canvas.getContext("2d");
        canvas.width = img.width;
        canvas.height = img.height;
        ctx.drawImage(img, 0, 0);

        var link = document.createElement('a');
        const ext = filename.substring(filename.lastIndexOf('.'));
        link.download = filename;
        link.href = canvas.toDataURL(`image/png`);
        console.log(link);
        link.click();
    }
    */
}

(function loadPageContextScript(){
    console.log('[contentScript] Loading pageContext.js...');
    var s = document.createElement('script');
    s.src = browser.runtime.getURL('contentScript/pageContext.js');
    console.log('[contentScript] pageContext.js URL:', s.src);
    (document.head||document.documentElement).appendChild(s);
    console.log('[contentScript] pageContext.js appended to DOM');
})()
