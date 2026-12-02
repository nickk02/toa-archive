// Connects Ruffle's fscommand events to the page's "<id>_DoFSCommand"
// function, which is how Flash Player told the page about saves. Ruffle
// exposes an onFSCommand property on its player elements instead.
(function() {
'use strict';

function handler(command, args) {
	for (var name in window) {
		if (/_DoFSCommand$/.test(name) && typeof window[name] === 'function') {
			window[name](command, args);
			return true;
		}
	}
	return false;
}

function hook(element) {
	if (element.nodeType === 1 && /^RUFFLE-/.test(element.tagName)) {
		element.onFSCommand = handler;
	}
	var found = element.querySelectorAll ?
		element.querySelectorAll('ruffle-player, ruffle-object, ruffle-embed') :
		[];
	for (var i = 0; i < found.length; i++) {
		found[i].onFSCommand = handler;
	}
}

if (typeof MutationObserver !== 'undefined') {
	new MutationObserver(function(records) {
		for (var i = 0; i < records.length; i++) {
			var added = records[i].addedNodes;
			for (var j = 0; j < added.length; j++) {
				hook(added[j]);
			}
		}
	}).observe(document, {childList: true, subtree: true});
}
hook(document);
})();
