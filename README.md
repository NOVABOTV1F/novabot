# novabot / sad_ai

**Professional AI Assistant Web App** by **Sudio_sad**

Deployed on Vercel. Base URL default: `https://dkey.my.id/v1`

## Fitur

- Chat streaming (SSE) & non-streaming
- Markdown rendering
- Riwayat chat (localStorage)
- Settings: API Key, Base URL, Model, Temperature, Max Tokens, System Prompt
- **Musik & Ambient** + 30 slot musik
- **30 Slot Prompt Cepat**
- Dark modern UI
- Mobile responsive

## Cara Deploy ke Vercel

1. Fork / push repo ini ke GitHub
2. Import project di [vercel.com](https://vercel.com)
3. Deploy (otomatis detect Next.js)
4. Buka app → Settings → isi **API Key** kamu

API Key disimpan di `localStorage` browser (client-side). Tidak ada key yang ditanam di server.

## Development lokal

```bash
npm install
npm run dev
```

Buka http://localhost:3000

## Environment (opsional)

Kamu bisa set default di Settings UI. Tidak wajib env var.

---

**sad_ai** • Sudio_sad
