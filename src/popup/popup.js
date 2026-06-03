
// default variables
var selectedText = null;
var imageList = null;
var mdClipsFolder = '';
var activeTabId = null;

const darkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
// set up event handlers
const cm = CodeMirror.fromTextArea(document.getElementById("md"), {
    theme: darkMode ? "xq-dark" : "xq-light",
    mode: "markdown",
    lineWrapping: true
});
cm.on("cursorActivity", (cm) => {
    const somethingSelected = cm.somethingSelected();
    var a = document.getElementById("downloadSelection");

    if (somethingSelected) {
        if(a.style.display != "block") a.style.display = "block";
    }
    else {
        if(a.style.display != "none") a.style.display = "none";
    }
});
document.getElementById("download").addEventListener("click", download);
document.getElementById("downloadSelection").addEventListener("click", downloadSelection);

const defaultOptions = {
    includeTemplate: false,
    clipSelection: true,
    downloadImages: false
}

const checkInitialSettings = options => {
    if (options.includeTemplate)
        document.querySelector("#includeTemplate").classList.add("checked");

    if (options.downloadImages)
        document.querySelector("#downloadImages").classList.add("checked");

    if (options.clipSelection)
        document.querySelector("#selected").classList.add("checked");
    else
        document.querySelector("#document").classList.add("checked");
}

const toggleClipSelection = options => {
    options.clipSelection = !options.clipSelection;
    document.querySelector("#selected").classList.toggle("checked");
    document.querySelector("#document").classList.toggle("checked");
    browser.storage.sync.set(options).then(() => clipSite()).catch((error) => {
        console.error(error);
    });
}

const toggleIncludeTemplate = options => {
    options.includeTemplate = !options.includeTemplate;
    document.querySelector("#includeTemplate").classList.toggle("checked");
    browser.storage.sync.set(options).then(() => {
        browser.contextMenus.update("toggle-includeTemplate", {
            checked: options.includeTemplate
        });
        try {
            browser.contextMenus.update("tabtoggle-includeTemplate", {
                checked: options.includeTemplate
            });
        } catch { }
        return clipSite()
    }).catch((error) => {
        console.error(error);
    });
}

const toggleDownloadImages = options => {
    options.downloadImages = !options.downloadImages;
    document.querySelector("#downloadImages").classList.toggle("checked");
    browser.storage.sync.set(options).then(() => {
        browser.contextMenus.update("toggle-downloadImages", {
            checked: options.downloadImages
        });
        try {
            browser.contextMenus.update("tabtoggle-downloadImages", {
                checked: options.downloadImages
            });
        } catch { }
    }).catch((error) => {
        console.error(error);
    });
}
const showOrHideClipOption = selection => {
    if (selection) {
        document.getElementById("clipOption").style.display = "flex";
    }
    else {
        document.getElementById("clipOption").style.display = "none";
    }
}

const clipSite = id => {
    if (!id) id = activeTabId;
    if (!id) {
        console.warn('[popup] clipSite called without tab id, querying active tab');
        return browser.tabs.query({ currentWindow: true, active: true }).then(tabs => {
            activeTabId = tabs[0]?.id;
            if (!activeTabId) {
                throw new Error('No active tab found to clip');
            }
            return clipSite(activeTabId);
        }).catch(err => {
            console.error('[popup] clipSite active tab query error:', err);
            showError(err);
        });
    }

    console.log('[popup] clipSite called, executing getSelectionAndDom in tab ' + id);
    return compatExecuteScript(id, {
        func: () => getSelectionAndDom()
    })
        .then((result) => {
            console.log('[popup] getSelectionAndDom result:', result ? 'got data' : 'null/undefined', result);
            if (result && result[0]) {
                showOrHideClipOption(result[0].selection);
                // Log debug info from content script
                if (result[0]._debug) {
                    console.log('[popup] Content script debug:', JSON.stringify(result[0]._debug));
                }
                if (result[0].__compatError) {
                    throw new Error('Content script execution failed: ' + result[0].__compatError);
                }
                if (!result[0].dom) {
                    const debug = result[0]._debug || {};
                    const detail = debug.domError ? ': ' + debug.domError : '';
                    throw new Error('Could not read page DOM' + detail);
                }

                let message = {
                    type: "clip",
                    dom: result[0].dom,
                    selection: result[0].selection
                }
                console.log('[popup] Sending clip message to background, dom length=' + (result[0].dom ? result[0].dom.length : 0));
                return browser.storage.sync.get(defaultOptions).then(options => {
                    return browser.runtime.sendMessage({
                        ...message,
                        ...options
                    }).then(() => {
                        console.log('[popup] Clip message sent to background');
                    }).catch(err => {
                        console.error('[popup] Failed to send clip message:', err);
                    });
                }).catch(err => {
                    console.error('[popup] Storage get error:', err);
                    showError(err);
                    return browser.runtime.sendMessage({
                        ...message,
                        ...defaultOptions
                    }).catch(err2 => {
                        console.error('[popup] Failed to send clip message (fallback):', err2);
                    });
                });
            } else {
                console.warn('[popup] getSelectionAndDom returned empty result');
            }
        }).catch(err => {
            console.error('[popup] clipSite error:', err);
            showError(err)
        });
}

// inject the necessary scripts
console.log('[popup] Starting initialization...');
browser.storage.sync.get(defaultOptions).then(options => {
    console.log('[popup] Options loaded, setting up UI...');
    checkInitialSettings(options);

    document.getElementById("selected").addEventListener("click", (e) => {
        e.preventDefault();
        toggleClipSelection(options);
    });
    document.getElementById("document").addEventListener("click", (e) => {
        e.preventDefault();
        toggleClipSelection(options);
    });
    document.getElementById("includeTemplate").addEventListener("click", (e) => {
        e.preventDefault();
        toggleIncludeTemplate(options);
    });
    document.getElementById("downloadImages").addEventListener("click", (e) => {
        e.preventDefault();
        toggleDownloadImages(options);
    });

    console.log('[popup] Querying active tab...');
    return browser.tabs.query({
        currentWindow: true,
        active: true
    });
}).then((tabs) => {
    var id = tabs[0].id;
    var url = tabs[0].url;
    activeTabId = id;
    console.log('[popup] Active tab id=' + id + ' url=' + url);
    console.log('[popup] Injecting browser-polyfill into tab...');
    return compatExecuteScript(id, {
        file: "/browser-polyfill.min.js"
    }).then(result => {
        console.log('[popup] Polyfill injected, result:', result);
        console.log('[popup] Injecting contentScript into tab...');
        return compatExecuteScript(id, {
            file: "/contentScript/contentScript.js"
        });
    }).then(result => {
        console.log('[popup] Content script injected, result:', result);
        console.log('[popup] Calling clipSite...');
        return clipSite(id);
    });
}).catch( (error) => {
    console.error('[popup] Initialization error:', error);
    showError(error);
});

// listen for notifications from the background page
browser.runtime.onMessage.addListener(notify);

//function to send the download message to the background page
function sendDownloadMessage(text) {
    if (text != null) {

        return browser.tabs.query({
            currentWindow: true,
            active: true
        }).then(tabs => {
            var message = {
                type: "download",
                markdown: text,
                title: document.getElementById("title").value,
                tab: tabs[0],
                imageList: imageList,
                mdClipsFolder: mdClipsFolder
            };
            return browser.runtime.sendMessage(message);
        });
    }
}

// event handler for download button
async function download(e) {
    e.preventDefault();
    await sendDownloadMessage(cm.getValue());
    window.close();
}

// event handler for download selected button
async function downloadSelection(e) {
    e.preventDefault();
    if (cm.somethingSelected()) {
        await sendDownloadMessage(cm.getSelection());
    }
}

//function that handles messages from the injected script into the site
function notify(message) {
    console.log('[popup] Received message type=' + message.type);
    // message for displaying markdown
    if (message.type == "display.md") {
        console.log('[popup] display.md received, markdown length=' + (message.markdown ? message.markdown.length : 0) + ', title=' + message.article?.title);

        // set the values from the message
        cm.setValue(message.markdown);
        document.getElementById("title").value = message.article.title;
        imageList = message.imageList;
        mdClipsFolder = message.mdClipsFolder;

        // show the hidden elements
        document.getElementById("container").style.display = 'flex';
        document.getElementById("spinner").style.display = 'none';
         // focus the download button
        document.getElementById("download").focus();
        cm.refresh();
        console.log('[popup] Markdown rendered successfully');
    } else if (message.type == "display.error") {
        console.error('[popup] display.error received:', message.error);
        showError(message.error);
    } else {
        console.log('[popup] Unknown message type, ignoring');
    }
}

function showError(err) {
    // show the hidden elements
    document.getElementById("container").style.display = 'flex';
    document.getElementById("spinner").style.display = 'none';
    cm.setValue(`Error clipping the page\n\n${err}`)
}
