(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  await wait(1500);
  const root = document.getElementById('root');
  return JSON.stringify({
    hash: location.hash,
    len: root ? root.innerHTML.length : -1,
    text: (document.body.innerText || '').slice(0, 120),
  });
})();
