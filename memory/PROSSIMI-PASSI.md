# Canzoniere Facile — stato e prossimi passi

**Salvato:** 2026-05-28  
**Decisioni utente:** **A2** catalogo SL · **B2** pulizia catalogo · **C3** solo locale, no push

**Progetto:** `C:\Users\picco\canzoniere-act`  
**Remote:** https://github.com/piccolin1971-eng/canzoniere-facile.git (main resta su 888 ACT / v1.0.4)

---

## Stato catalogo SL (locale)

| Area | Stato |
|------|--------|
| **Catalogo attivo** | `src/songs/catalogo-sl.ts` — **220 canti** |
| **Liste UI** | Sottotitolo/variante visibile (arancione) + codice · sezione — `src/songDisplay.ts`, `SongCard`, scalette, prev/next canto |
| **Classificatore 4 momenti** | Aggiornato: Offertorio **11** canti (era 8); *Come Maria* e *Le mani alzate* inclusi |
| **Decisioni** | A2/B2/C3 — no push su GitHub |

### Pulizia applicata (B2, 2026-05-28)

- **9 doppioni rimossi** (`npm run apply-cleanup`) — versioni corte Loreto/Seminario dove esiste copia più completa (wishlist/Longarone)
- **4 canti corretti** (`npm run apply-sl-quality`) — accordi `FA#-` / posizioni dita riclassificati; righe duplicate in Santo S. Gregorio
- **check-songs:** 220 canti, **2 refusi** residui (es. `seminario-tutte-le-promesse` — “amen” ripetuto, probabile testo liturgico)
- **19 varianti “SANTO”** — volutamente tenute (formulari/melodie diverse)
- **4 SANTO identici** (Gen Rosso G/S, Gen Verde, Rock) — stesso testo, tonalità diverse; **non rimossi** (esenzione liturgica). Opzionale: tenere solo `longarone-santo` + varianti con testo diverso

---

## App (funzioni già presenti)

- Home, Cerca, Sezioni, A–Z, Tematiche, Preferiti, Scalette
- Canto: accordi, A−/A+, trasposizione, auto-scroll, prev/next **scaletta attiva**
- Aggiungi/modifica canto (incolla + file)
- APK su main: **1.0.4** (catalogo 888 ACT) — **non** riflette questo catalogo SL finché non si fa merge/commit

---

## Prossimi passi (quando riprendi)

### Catalogo / dati
1. Valutare i **4 SANTO a testo identico** — unificare o aggiungere subtitle tonalità chiaro
2. **Autori** — seed manuali (no scraping web)
3. **Ricerca nelle strofe** + disambiguazione risultati
4. Altri import dal backup su richiesta (`npx tsx scripts/import-from-backup-report.ts`)

### UX (dopo B2)
5. **Modalità messa** — flusso continuo scaletta
6. Tematiche liturgiche Inizio/Offertorio/Comunione/Fine (codice parziale in locale)
7. Accordatore — `memory/IDEA-accordatore-e-migliorie.md`
8. Sync Celebra — rimandato

---

## Script utili

```bash
cd c:\Users\picco\canzoniere-act
npx expo start
npm run check-songs
npm run plan-cleanup
npm run apply-cleanup
npm run apply-sl-quality
npx tsx scripts/import-from-backup-report.ts
```

---

## File chiave

- `src/songs/catalogo-sl.ts` — catalogo attivo (220)
- `src/songs/backup-2026-06-02/` — backup ACT
- `scripts/plan-duplicate-cleanup.json` — ultimo piano doppioni
- `scripts/check-songs-report.json` — qualità
- `scripts/import-from-backup-report.json` — import A2

---

## Progetti correlati

- **Celebra Facile:** `C:\Users\picco\celebra-facile-dev`
- **Console Canti:** `C:\Users\picco\consolecanti`
