const fs = require('fs');

// Alchemy Key'ler (senin key'lerin)
const ALCHEMY_KEYS = {
  ETH: 'xIQ1Y1UKLvLhtLUsLFsQA',
  BNB: '9qA-lDf7gM7eXyrm93m2N',
  SOL: 'Tj-_nPbjawaJruGhSCXML'
};

// whales.json oku
const rawData = JSON.parse(fs.readFileSync('whales.json', 'utf8'));

// Tüm 200 cüzdanı al
const allWallets = [
  ...rawData.ethereum.map(addr => ({ address: addr, chain: 'ETH' })),
  ...rawData.bnb.map(addr => ({ address: addr, chain: 'BNB' })),
  ...rawData.solana.map(addr => ({ address: addr, chain: 'SOL' })),
  ...rawData.bitcoin.map(addr => ({ address: addr, chain: 'BTC' }))
];

// wallet/ klasörü
if (!fs.existsSync('wallet')) fs.mkdirSync('wallet');

// Ortak CSS
const commonCSS = `
  body { font-family: 'Inter', sans-serif; background: #0a0e17; color: #e2e8f0; }
  .card { @apply bg-gray-800/60 backdrop-blur-lg border border-gray-700 rounded-2xl p-6 shadow-xl; }
  .live-dot { @apply w-2 h-2 bg-green-400 rounded-full animate-pulse; }
`;

// SAYFA OLUŞTUR
function createPage(wallet) {
  const addr = wallet.address.toLowerCase();
  const fileName = `${addr}.html`;
  const filePath = `wallet/${fileName}`;

  let apiScript = '';
  let liveScript = '';
  let color = 'gray';
  let chainLabel = wallet.chain;

  if (wallet.chain === 'ETH') {
    color = 'emerald';
    apiScript = `
      async function loadHistory() {
        try {
          const res = await fetch('https://eth-mainnet.g.alchemy.com/v2/${ALCHEMY_KEYS.ETH}', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              jsonrpc: "2.0", id: 1,
              method: "alchemy_getAssetTransfers",
              params: [{ fromAddress: "${addr}", category: ["external", "erc20"], maxCount: "0x5" }]
            })
          });
          const data = await res.json();
          const history = document.getElementById('history');
          history.innerHTML = '';
          if (data.result?.transfers) {
            data.result.transfers.slice(0, 5).forEach(tx => {
              const div = document.createElement('div');
              div.className = 'p-3 border-b border-gray-700 text-sm';
              const value = tx.value ? (parseInt(tx.value, 16) / 1e18).toFixed(6) : (tx.asset || 'Token');
              div.innerHTML = \`<strong>\${value}</strong><br><small>\${tx.to?.slice(0,10)}...</small>\`;
              history.appendChild(div);
            });
          } else {
            history.innerHTML = '<p class="text-gray-400">İşlem bulunamadı.</p>';
          }
        } catch (e) {
          document.getElementById('history').innerHTML = '<p class="text-gray-400">Yüklenemedi.</p>';
        }
      }
    `;
    liveScript = `
      // ETH Canlı İşlem (WebSocket)
      const ws = new WebSocket('wss://eth-mainnet.g.alchemy.com/v2/${ALCHEMY_KEYS.ETH}');
      ws.onopen = () => {
        ws.send(JSON.stringify({
          jsonrpc: "2.0", id: 1,
          method: "alchemy_subscribe",
          params: ["alchemy_pendingTransactions", { fromAddress: "${addr}" }]
        }));
      };
      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (data.params?.result) {
          const tx = data.params.result;
          const live = document.getElementById('live');
          const div = document.createElement('div');
          div.className = 'bg-emerald-900 p-3 rounded mb-2 animate-pulse text-sm text-emerald-300';
          const val = tx.value ? (parseInt(tx.value, 16) / 1e18).toFixed(4) : 'Token';
          div.innerHTML = \`Canlı: \${val} ETH → \${tx.to?.slice(0,10)}...\`;
          live.prepend(div);
          if (live.children.length > 10) live.removeChild(live.lastChild);
        }
      };
    `;
  }

  else if (wallet.chain === 'BNB') {
    color = 'amber';
    apiScript = apiScript.replace(/eth-mainnet/g, 'bsc-mainnet').replace(ALCHEMY_KEYS.ETH, ALCHEMY_KEYS.BNB);
    liveScript = liveScript.replace(/eth-mainnet/g, 'bsc-mainnet').replace(ALCHEMY_KEYS.ETH, ALCHEMY_KEYS.BNB).replace('ETH', 'BNB');
  }

  else if (wallet.chain === 'SOL') {
    color = 'cyan';
    chainLabel = 'Solana';
    apiScript = `
      async function loadHistory() {
        try {
          const res = await fetch('https://solana-mainnet.g.alchemy.com/v2/${ALCHEMY_KEYS.SOL}', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              jsonrpc: "2.0", id: 1,
              method: "getSignaturesForAddress",
              params: ["${addr}", { limit: 5 }]
            })
          });
          const data = await res.json();
          const history = document.getElementById('history');
          history.innerHTML = '';
          data.result?.forEach(sig => {
            const div = document.createElement('div');
            div.className = 'p-3 border-b border-gray-700 text-sm';
            div.innerHTML = \`<strong>\${sig.err ? 'Başarısız' : 'Başarılı'}</strong><br><small>\${sig.signature.slice(0,10)}...</small>\`;
            history.appendChild(div);
          });
        } catch (e) {
          document.getElementById('history').innerHTML = '<p class="text-gray-400">Yüklenemedi.</p>';
        }
      }
    `;
    liveScript = `
      // SOL Canlı (Alchemy desteklemiyor → polling fallback)
      setInterval(async () => {
        try {
          const res = await fetch('https://solana-mainnet.g.alchemy.com/v2/${ALCHEMY_KEYS.SOL}', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              jsonrpc: "2.0", id: 1,
              method: "getSignaturesForAddress",
              params: ["${addr}", { limit: 1 }]
            })
          });
          const data = await res.json();
          if (data.result?.[0]) {
            const live = document.getElementById('live');
            const div = document.createElement('div');
            div.className = 'bg-cyan-900 p-3 rounded mb-2 animate-pulse text-sm text-cyan-300';
            div.innerHTML = \`Canlı: SOL işlem → \${data.result[0].signature.slice(0,10)}...\`;
            live.prepend(div);
            if (live.children.length > 10) live.removeChild(live.lastChild);
          }
        } catch (e) {}
      }, 15000);
    `;
  }

  else if (wallet.chain === 'BTC') {
    color = 'orange';
    chainLabel = 'Bitcoin';
    apiScript = `
      async function loadHistory() {
        try {
          const res = await fetch('https://blockstream.info/api/address/${addr}/txs');
          const txs = await res.json();
          const history = document.getElementById('history');
          history.innerHTML = '';
          txs.slice(0, 5).forEach(tx => {
            const div = document.createElement('div');
            div.className = 'p-3 border-b border-gray-700 text-sm';
            div.innerHTML = \`<strong>\${tx.vout[0]?.value / 100000000 || '???'} BTC</strong><br><small>\${tx.txid.slice(0,10)}...</small>\`;
            history.appendChild(div);
          });
        } catch (e) {
          document.getElementById('history').innerHTML = '<p class="text-gray-400">Yüklenemedi.</p>';
        }
      }
    `;
    liveScript = `
      // BTC Canlı (Blockstream)
      setInterval(async () => {
        try {
          const res = await fetch('https://blockstream.info/api/address/${addr}/txs');
          const txs = await res.json();
          if (txs[0]) {
            const live = document.getElementById('live');
            const div = document.createElement('div');
            div.className = 'bg-orange-900 p-3 rounded mb-2 animate-pulse text-sm text-orange-300';
            div.innerHTML = \`Canlı: BTC işlem → \${txs[0].txid.slice(0,10)}...\`;
            live.prepend(div);
            if (live.children.length > 10) live.removeChild(live.lastChild);
          }
        } catch (e) {}
      }, 30000);
    `;
  }

  const html = `<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0"/>
  <title>${addr.slice(0,8)}... — ${chainLabel}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style>${commonCSS}</style>
</head>
<body class="min-h-screen p-6">

  <a href="/" class="text-cyan-400 hover:text-cyan-300 mb-6 inline-block text-sm">
    ← Ana Sayfa
  </a>

  <div class="max-w-4xl mx-auto space-y-6">

    <div class="card">
      <div class="flex justify-between items-center">
        <div>
          <h1 class="text-2xl font-bold">${addr.slice(0,8)}...${addr.slice(-6)}</h1>
          <p class="font-mono text-sm text-gray-400 mt-1">${addr}</p>
        </div>
        <span class="px-3 py-1 rounded-full text-xs font-bold bg-${color}-900 text-${color}-300">
          ${chainLabel}
        </span>
      </div>
    </div>

    <div class="card">
      <h2 class="text-lg font-bold mb-2">Toplam Bakiye</h2>
      <p id="balance" class="text-3xl font-bold text-cyan-400">Yükleniyor...</p>
      <p id="usd" class="text-sm text-gray-400">USD: Yükleniyor...</p>
    </div>

    <div class="card">
      <h2 class="text-lg font-bold mb-3">İşlem Geçmişi</h2>
      <div id="history" class="space-y-2">
        <p class="text-gray-500">Yükleniyor...</p>
      </div>
    </div>

    <div class="card border-green-500">
      <h2 class="text-lg font-bold mb-3 flex items-center gap-2 text-green-400">
        Canlı İşlemler <div class="live-dot"></div>
      </h2>
      <div id="live" class="space-y-2 min-h-20">
        <p class="text-gray-500">İşlem bekleniyor...</p>
      </div>
    </div>

  </div>

  <script>
    const address = "${addr}";
    ${apiScript}
    ${liveScript}
    window.onload = () => {
      loadHistory();
      // Bakiye (örnek)
      document.getElementById('balance').innerText = 'Yükleniyor...';
    };
  </script>
</body>
</html>`;

  fs.writeFileSync(filePath, html, 'utf8');
  console.log(`Oluşturuldu: wallet/${fileName}`);
}

allWallets.forEach(createPage);

console.log(`\nTüm ${allWallets.length} cüzdan sayfası oluşturuldu!`);