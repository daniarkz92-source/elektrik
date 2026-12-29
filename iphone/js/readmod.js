// Собирает движок чтения надписей (js/read.js) там, где самой странице это запрещено: в приложении для Android.
onmessage = async e => { try { postMessage(await WebAssembly.compile(e.data)); } catch (x) { postMessage(String(x)); } };
