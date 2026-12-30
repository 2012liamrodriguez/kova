# KOVA

**Your private AI teammate.** It plans, writes and solves problems for you and your business, right on your phone.

KOVA's brain runs inside your phone, so it works without the internet once it's downloaded, and your chats never leave your device.

## Install it

1. Open **https://2012liamrodriguez.github.io/kova/** on your phone
   - **Android:** in Chrome
   - **iPhone:** in Safari (iOS 26 or newer)
2. Sign in, choose a brain and download it (use Wi-Fi: it's a big download).
3. Add it to your home screen:
   - **Android:** menu ⋮ → **Install app**
   - **iPhone:** Share → **Add to Home Screen**

## What it does

- Chats like a real assistant, with answers that appear as they're written, and a living orb that thinks with it
- **Looks things up:** facts on Wikipedia, today's world news and the weather
- **Reads websites:** send a link and ask "¿qué dice?" or "summarize this", and KOVA reads the page for you
- **Sees your photos:** send a picture and ask about it (its eyes run on the phone too)
- **Reads documents:** PDF, Word, PowerPoint and text files
- **Makes pictures:** "draw me an astronaut cat"
- **Makes files (Premium):** Word, PowerPoint, Excel and PDF, in KOVA's colors: "hazme una presentación sobre los planetas", "make an Excel budget", "pásalo a PDF". Download them or share them on WhatsApp
- **Does things on your phone:** calls, messages, WhatsApp, email, maps, music, alarms, reminders and notes, and opens Uber, Waze, Amazon, Netflix, the app store, Google Translate, Instagram and TikTok with things ready, always with a tap from you
- Remembers what matters to you between chats
- Talks and listens: press the microphone, and hear the answers
- Four brains: **Fast**, **Normal** and **Smart** inside the phone, and **Online** (Gemma 4) for any phone

## Free and Premium

| | Free | Premium |
|---|---|---|
| Messages | 30 a day | Unlimited |
| Brains | Fast, Normal | Fast, Normal, Smart |
| Think more | | ✓ |
| Memory between chats | ✓ | ✓ |
| Pictures | 3 a day | Unlimited |
| Word, PowerPoint, Excel and PDF files | | ✓ |

## Privacy

Your messages, KOVA's answers, your photos, files, notes and what it remembers stay on your phone. Only search words go to Wikipedia or Open-Meteo, and only picture descriptions go to the picture maker. The server only knows how many messages and pictures you used today and whether you have Premium. Read the [privacy policy](privacy.html) and the [terms](terms.html).

## Built with

[WebLLM](https://github.com/mlc-ai/web-llm) and Qwen 3.5 for the AI on the phone, [Transformers.js](https://huggingface.co/docs/transformers.js) for its eyes, [PDF.js](https://mozilla.github.io/pdf.js/) and [JSZip](https://stuk.github.io/jszip/) for documents, [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) and [jsPDF](https://github.com/parallax/jsPDF) for the files KOVA makes, [Cloudflare Workers AI](https://developers.cloudflare.com/workers-ai/) (FLUX.1 schnell) for pictures, [Supabase](https://supabase.com) for accounts, and [Polar](https://polar.sh) for payments.

The server part (the database and the `kova-premium` and `kova-read` functions) is in the [`server`](server) folder.
