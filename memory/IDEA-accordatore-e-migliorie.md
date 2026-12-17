# Idea: accordatore e altre migliorie Canzoniere

**Stato:** in valutazione (31 mag 2026) — non implementato  
**Escluso da questo documento:** sync / link con Celebra Facile (vedi `PROSSIMI-PASSI.md` voce separata)

---

## Accordatore chitarra (microfono)

### Obiettivo
Tile **Accordatore** in Home per accordare in prova (sacrestia), senza uscire dall’app.

### Opzioni trovate sul web

| Approccio | Cosa | Tempo | Note |
|-----------|------|-------|------|
| **A — WebView + sito embed** | `https://code4music.github.io/tuner` | ~0,5 gg | Gratis, no ads, iframe esplicito; serve internet |
| **A2 — GuitarApp embed** | iframe da guitarapp.com | ~0,5 gg | Gratis con link “powered by GuitarApp” obbligatorio |
| **B — Libreria nel progetto** | `guitar-tuner` (tuning-fork), pitchcraft (MIT) | 1–2 gg | HTML bundled in WebView; meno dipendenza esterna |
| **C — Nativo** | Tuneo, react-native-pitchy | 2–4+ gg | Migliore su APK; più complesso (TurboModules) |
| **D — Link esterno** | Apre browser (TuningFork, ecc.) | minuti | Poco integrato |

### Limiti
- **Web / Expo web:** microfono ok, pitch detection debole o assente
- **APK:** serve `react-native-webview` + permesso `RECORD_AUDIO` (non in package.json oggi)
- Rumore in chiesa → precisione “da prova”, non da luthier

### Roadmap suggerita (quando si decide)
1. MVP: WebView → code4music.github.io/tuner  
2. Se mic in WebView delude: pagina locale + `guitar-tuner` o pitchcraft (MIT)  
3. Evitare `@chordbook/tuner` (GPL-3.0) senza valutare copyleft

### Stime tempo
- MVP WebView: **~0,5 giorno**
- v1 integrata (UI stile app + test tablet): **2–4 giorni**
- Qualità “app store tuner”: **1–2 settimane**

---

## Quattro tematiche liturgiche (Inizio / Offertorio / Comunione / Fine)

**Stato codice (locale, non pushato):** classificatore automatico + UI tematiche + scalette “Aggiungi per momento”.  
**Non fatto:** report su tutto il catalogo, tuning regole (es. Come Maria), commit.

---

## Altre migliorie Canzoniere (senza Celebra)

Vedi anche `PROSSIMI-PASSI.md`. Priorità consigliata:

### Alta — uso in messa / prova
1. **Prev/Next sulla scaletta attiva** nel canto (oggi prev/next spesso segue A–Z, non l’ordine scaletta)
2. **Banner scaletta attiva** su Home e Cerca
3. **Modalità messa** — flusso continuo: canto → avanti/indietro scaletta, A-/A+, auto-scroll già presente sul canto
4. **Commit + report classificatore** 4 tematiche

### Catalogo / dati
5. **Pulizia doppioni** — `plan-duplicate-cleanup.json` (~228 candidati)
6. **Fix 14 canti** con accordi nel testo (`check-songs-report.json`)
7. **Autori** — seed manuali + `--propagate-title`; stop batch web rumoroso
8. **Ricerca nelle strofe** + disambiguazione (autore, tonalità nei risultati)
9. **Validazione classificatore** con `scripts/libretto.json` (marcatori i/o/c/f)

### UX canto (già parzialmente presente)
- **Trasposizione** — già in `canto/[id].tsx` (+/- semitoni, salva per canto)
- Da valutare: **solo testo / solo accordi**, **capo virtuale** (UX diversa da trasposizione), **schermo intero**

### Utilità (dopo accordatore)
10. **Metronomo** semplice (più facile del tuner)
11. **Export scaletta** (testo/PDF per coro)
12. **Backup** preferiti, scalette, trasposizioni, canti utente
13. **Versione app** in Impostazioni (come Celebra Facile)

---

## Decisione utente (31 mag 2026)

Accordatore e resto **rimandati** — documento per decisione futura.
