// Single-file chat UI served at "/" so visitors can try the agent without Mastra Studio.
export const CHAT_HTML = /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Helpdesk Agent · Mastra demo</title>
<style>
  :root { --bg:#f6f7f9; --card:#fff; --ink:#1b1f24; --muted:#5f6b7a; --line:#e3e6ea; --accent:#2f5bea; --user:#2f5bea; }
  @media (prefers-color-scheme: dark) {
    :root { --bg:#101317; --card:#181c22; --ink:#e7eaee; --muted:#97a1ad; --line:#2a3038; --accent:#7d9bff; --user:#3d63e0; }
  }
  * { box-sizing:border-box; }
  body { margin:0; font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif; background:var(--bg); color:var(--ink); }
  .wrap { max-width:760px; margin:0 auto; min-height:100dvh; display:flex; flex-direction:column; padding:0 16px; }
  header { padding:28px 0 12px; }
  h1 { font-size:1.35rem; margin:0 0 4px; }
  header p { margin:0; color:var(--muted); font-size:.95rem; }
  #log { flex:1; display:flex; flex-direction:column; gap:12px; padding:16px 0; }
  .msg { max-width:88%; padding:10px 14px; border-radius:14px; white-space:pre-wrap; overflow-wrap:anywhere; }
  .user { align-self:flex-end; background:var(--user); color:#fff; border-bottom-right-radius:4px; }
  .bot { align-self:flex-start; background:var(--card); border:1px solid var(--line); border-bottom-left-radius:4px; }
  .sources { margin-top:10px; padding-top:8px; border-top:1px solid var(--line); font-size:.85rem; color:var(--muted); }
  .sources div { margin-top:4px; }
  .err { color:#c0392b; }
  .typing { color:var(--muted); font-style:italic; }
  .chips { display:flex; flex-wrap:wrap; gap:8px; }
  .chips button { font:inherit; font-size:.9rem; padding:6px 12px; border-radius:999px; border:1px solid var(--line); background:var(--card); color:var(--ink); cursor:pointer; }
  .chips button:hover { border-color:var(--accent); }
  form { position:sticky; bottom:0; display:flex; gap:8px; padding:12px 0 20px; background:var(--bg); }
  input { flex:1; font:inherit; padding:12px 14px; border-radius:10px; border:1px solid var(--line); background:var(--card); color:var(--ink); }
  input:focus { outline:2px solid var(--accent); outline-offset:1px; }
  form button { font:inherit; padding:0 18px; border-radius:10px; border:0; background:var(--accent); color:#fff; cursor:pointer; }
  form button:disabled { opacity:.5; cursor:default; }
  footer { color:var(--muted); font-size:.8rem; padding-bottom:12px; }
  footer a { color:inherit; }
</style>
</head>
<body>
<div class="wrap">
  <header>
    <h1>IT Helpdesk Agent</h1>
    <p>Built with Mastra. Answers only from six company IT guides, cites a word-for-word quote for every claim, and says so when the guides don't cover your question.</p>
  </header>
  <div id="log">
    <div class="chips" id="chips">
      <button>my vpn keeps dropping when I work from a hotel</button>
      <button>I'm locked out after too many wrong password tries</button>
      <button>printer connection fails with error 0x0000011b</button>
      <button>what is the company holiday schedule?</button>
    </div>
  </div>
  <form id="f">
    <input id="q" maxlength="500" autocomplete="off" placeholder="Ask an IT question…" aria-label="Your question">
    <button id="send">Send</button>
  </form>
  <footer>Demo · answers come from sample docs, not a real company · <a href="https://github.com/Adeyemi-authentic/helpdesk-agent-mastra">source</a></footer>
</div>
<script>
  const log = document.getElementById('log'), q = document.getElementById('q'), send = document.getElementById('send');
  let threadId = sessionStorage.getItem('threadId');
  if (!threadId) { threadId = crypto.randomUUID(); sessionStorage.setItem('threadId', threadId); }

  function add(cls, text) {
    const d = document.createElement('div'); d.className = 'msg ' + cls;
    if (cls === 'bot') {
      const i = text.search(/\\n\\s*\\**Sources:?\\**/i);
      const esc = (i >= 0 ? text.slice(0, i) : text).trim()
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      d.innerHTML = esc.replace(/\\*\\*(.+?)\\*\\*/g, '<strong>$1</strong>');
      if (i >= 0) {
        const s = document.createElement('div'); s.className = 'sources';
        s.textContent = 'Sources';
        text.slice(i).split('\\n').map(l => l.trim()).filter(l => /^\\[\\d+\\]/.test(l))
          .forEach(l => { const r = document.createElement('div'); r.textContent = l; s.appendChild(r); });
        d.appendChild(s);
      }
    } else d.textContent = text;
    log.appendChild(d); d.scrollIntoView({ behavior: 'smooth', block: 'end' }); return d;
  }

  async function ask(text) {
    text = text.trim(); if (!text) return;
    document.getElementById('chips')?.remove();
    add('user', text); q.value = ''; send.disabled = true;
    const wait = add('bot typing', 'Searching the helpdesk docs…');
    try {
      const r = await fetch('/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, threadId }) });
      const data = await r.json().catch(() => ({}));
      wait.remove();
      if (!r.ok) add('bot err', data.error || 'Something went wrong.');
      else add('bot', data.text || '');
    } catch { wait.remove(); add('bot err', 'Network error. Please try again.'); }
    send.disabled = false; q.focus();
  }

  document.getElementById('f').addEventListener('submit', e => { e.preventDefault(); ask(q.value); });
  document.getElementById('chips').addEventListener('click', e => { if (e.target.tagName === 'BUTTON') ask(e.target.textContent); });
</script>
</body>
</html>`;
