# KURALMOZHI — Client Demo Command Matrix & Future Enhancements

## Part A: Verified Voice Command Coverage Matrix (22 Modules × 5+ Variations)

All 22 universal business modules support Tamil, Tanglish, and Indian English commands without restricting the speaker to one fixed phrase:

| # | Module | 5 Verified Natural Variations |
|---|---|---|
| 1 | Dashboard | `Dashboard open pannu`, `Open dashboard`, `Home page kaattu`, `Inniku summary sollu`, `Show dashboard` |
| 2 | AI Assistant | `KuralMozhi help pannu`, `Assistant open pannu`, `Voice page kaattu`, `Open assistant`, `Vanakkam` |
| 3 | Sales & Billing | `Bill create pannu`, `Bill podu`, `Oru bill ready pannu`, `New invoice open pannu`, `பில் போடு`, `Create a bill` |
| 4 | Products & Services | `Product add pannu`, `New product create pannu`, `Service add pannu`, `Products page kaattu`, `Open catalog` |
| 5 | Purchases | `Purchase entry podu`, `Purchase entry pannu`, `Add purchase`, `Purchases list kaattu`, `Open purchases` |
| 6 | Inventory | `Rice stock kaattu`, `Inventory page kaattu`, `Low stock items sollu`, `Stock check pannu`, `Open inventory` |
| 7 | Customers | `Ravi details kaattu`, `Customer add pannu`, `Customers page open pannu`, `Open customers`, `Ravi balance sollu` |
| 8 | Suppliers | `Supplier add pannu`, `Add supplier`, `Suppliers page kaattu`, `Open suppliers`, `Murugan Agro balance evlo` |
| 9 | Payments | `Payment record pannu`, `Record payment`, `Payments page kaattu`, `Open payments`, `Pending customer payments sollu` |
| 10 | Income | `Income add pannu`, `Income entry podu`, `Income page kaattu`, `Open income`, `Total income evlo` |
| 11 | Expenses | `Petrol expense 300 add pannu`, `Transport expense 250 add pannu`, `Expenses page kaattu`, `Open expenses`, `Inniku expenses evlo` |
| 12 | Accounts & Ledger | `Ledger kaattu`, `Accounts page open pannu`, `Trial balance kaattu`, `Open ledger`, `Show accounts` |
| 13 | Cash & Bank | `Cash balance sollu`, `Bank balance sollu`, `Cash and bank open pannu`, `Cashbook kaattu`, `Show bank` |
| 14 | GST & Tax | `GST calculate pannu`, `GST 1000-ku 18 percent evlo?`, `1180 rupees reverse GST remove pannu`, `GSTR-1 kaattu`, `Open GST calculator` |
| 15 | Profit & Loss | `Inniku profit evlo`, `Profit report kaattu`, `Profit and loss sollu`, `Net profit evlo?`, `Monthly profit and loss report kaattu` |
| 16 | Quotations | `Quotation create pannu`, `New quotation open pannu`, `Quotations page kaattu`, `Open quotations`, `Estimate create pannu` |
| 17 | Reports | `Monthly report kaattu`, `Sales report kaattu`, `Inventory report generate pannu`, `Reports page open pannu`, `Open monthly reports` |
| 18 | Calculator | `Calculator open pannu`, `Open calculator`, `Calculate 500 plus 250`, `1000 rupees 15 percent discount calculate pannu`, `Purchase price 400 selling price 500 margin evlo` |
| 19 | Staff | `Staff details kaattu`, `Staff page open pannu`, `Staff list sollu`, `Staff add pannu`, `Open staff` |
| 20 | Reminders | `Reminder set pannu`, `Add reminder`, `Reminders page kaattu`, `Alerts open pannu`, `Open reminders` |
| 21 | Settings | `Settings open pannu`, `Settings page kaattu`, `Open settings`, `Tamil-la pesu`, `English-la pesu` |
| 22 | Security & Backup | `Backup prepare pannu`, `Prepare backup`, `Backup page open pannu`, `Open security`, `Security settings open pannu` |

### Voice-Based Form Filling & Context Preservation Flow
- `"Ravi-ku rendu kilo rice bill podu"` → opens Billing, selects customer **Ravi Kumar**, adds **2 kg Rice**, computes real GST/subtotal, speaks total.
- `"Innum rendu add pannu"` → increments last item (**Rice**) by +2 kg.
- `"Sugar oru kilo add pannu"` → adds **1 kg Sugar**.
- `"Last item remove pannu"` → removes **Sugar**, recalculates live total.
- `"Quantity change pannu"` → asks clarifying question without guessing.
- `"Rice quantity 2 kilo change pannu"` → sets Rice to **2 kg**.
- `"Cash payment"` → requests explicit confirmation before database mutation.
- `"Confirm pannu"` / `"Cancel pannu"` → atomically commits or aborts transaction.

---

## Part B: Future Enhancement Roadmap (Not Active in Current Demo Build)

These capabilities are intentionally deferred beyond the current client demo phase and left unimplemented to keep the demo lightweight, deterministic, and fast:

1. **Sarvam AI Speech Recognition**: Streaming Tamil/Tanglish ASR integration (`saarika` / `saaras`) for high-accuracy regional code-mixed speech over noisy shop environments.
2. **Whisper Model Optimization**: Quantized CTranslate2/INT8 Faster-Whisper streaming worker with GPU acceleration and custom shop-lexicon initial prompts.
3. **AI4Bharat IndicConformer**: Conformer-CTC Tamil acoustic model integration for domain-specific phonetic robustness without external cloud dependency.
4. **Gemini or Advanced LLM Function Calling**: Typed Gemini / structured tool-calling adapter with strict allowlist validation, replacing heuristic slots for complex compound multi-clause queries.
5. **Custom Tanglish Speech Dataset**: Annotated audio corpus of Tamil shopkeeper terminology (measures, groceries, hardware, salon/repair jargon, code-switched phrases).
6. **Model Fine-Tuning**: Domain LoRA / acoustic adaptation fine-tuning on curated merchant utterances and corrections logged with consent.
7. **Advanced Wake-Word Detection**: Lightweight on-device Porcupine / openWakeWord hotword spotter replacing full browser continuous ASR standby.
8. **Offline Intelligent AI Models**: Local quantized small language model (SLM) + local VITS Tamil TTS runtime for zero-internet shop installations.
9. **Android Background Voice Assistant**: Kotlin ForegroundService + Android AudioRecord wake-word bridge synced with KURALMOZHI Web/PWA or native shell.
