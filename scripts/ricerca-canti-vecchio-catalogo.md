# Ricerca canti nel vecchio catalogo (backup 2026-06-02)

**Progetto:** `C:\Users\picco\canzoniere-act`  
**Data ricerca:** 2 giugno 2026  
**Metodo:** normalizzazione titoli/testi (`normalizeLyricsContent` da `scripts/song-match-utils.ts`, stessa logica di `scripts/check-songs.ts`); match su titolo e corpo testi (frasi distintive ≥4–5 parole).

## Fonti consultate

| Priorità | Percorso | Note |
|----------|----------|------|
| 1 | `src/songs/backup-2026-06-02/imported.ts` + `index.ts` | **Vecchio file** (~858 canti in `imported.ts` + ~20 built-in in `index.ts`) |
| 2 | `src/songs/catalogo-sl.ts` | Catalogo attuale (224 canti) |
| 3 | `loreto-parsed.json`, `liturgico-new-songs-estimate.json` | Nessuna occorrenza aggiuntiva per le query sotto |

---

## Riepilogo

| # | Query | Esito (vecchio backup) | Esito (catalogo attuale) |
|---|--------|------------------------|---------------------------|
| 1 | camminiamo sulla strada | **FOUND** | **NOT FOUND** |
| 2 | che gioia ci hai dato | **FOUND** | **FOUND** |
| 3 | con il mio canto dolce signore | **FOUND** | **FOUND** (testo in altro titolo) |
| 4 | dove due o tre | **FOUND** | **FOUND** |
| 5 | è / e la mia strada che porta a te | **PARTIAL** | **PARTIAL** |
| 6 | Evenu shalom / Shalom | **FOUND** | **NOT FOUND** |
| 7 | Guardaci Tu Signore siamo tuoi | **FOUND** | **PARTIAL** |
| 8 | Ma il vostro posto è là | **FOUND** | **FOUND** |
| 9 | madonna nera | **FOUND** (solo testo) | **NOT FOUND** |
| 10 | madre io vorrei | **FOUND** | **FOUND** |
| 11 | quanto amore chiede questa lunga attesa | **FOUND** | **FOUND** |
| 12 | segni nuovi oggi nascono già | **FOUND** | **FOUND** |
| 13 | stasera sono a mani vuote o Dio | **FOUND** | **FOUND** |

**Sintesi:** nel **vecchio backup** tutte le richieste risultano almeno **PARTIAL** o **FOUND**; **3 query** (1, 6, 9) **non compaiono** nel catalogo attuale `catalogo-sl.ts`. La query **5** usa nel database la variante **«è la *tua* strada che porta a te»** (Gen Rosso, *Resta qui con noi*), non «mia strada».

---

## Dettaglio per canto

### 1. Camminiamo sulla strada

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (backup) · **NOT FOUND** (attuale) |
| **Catalogo** | backup |
| **id** | `camminiamo-sulla-strada` |
| **code** | LA45 |
| **title** | CAMMINIAMO SULLA STRADA |
| **subtitle** | — |
| **Riga corrispondente** | «Camminiamo sulla strada, / che han percorso i santi tuoi» |
| **Note** | Nel catalogo attuale compaiono solo frasi simili («camminiamo verso te», ecc.), non questo canto. |

---

### 2. Che gioia ci hai dato

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (entrambi) |
| **Match principale (backup)** | `resurrezione` · **186** · *Resurrezione* (Gen Rosso) |
| **Match principale (attuale)** | `seminario-risurrezione` · **SM036** · *RESURREZIONE* (Gen rosso) |
| **Riga corrispondente** | «Che gioia ci hai dato Signore del cielo» / «…vestito di luce» |
| **Altri hit nel backup** | `gente-di-tutto-il-mondo-in-mi` (SP212, testo affine ~12% sim.); `seminario-risurrezione` (SM036, ~82% sim. con 186) |
| **Note** | Stesso ritornello liturgico pasquale; versione seminario quasi identica a Gen Rosso. |

---

### 3. Con il mio canto, dolce Signore

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (entrambi) |
| **Backup – titolo dedicato** | `come-canto-d-amore` · **013** · *Come canto d’amore* |
| **Backup / attuale – testo in altro brano** | `seminario-come-maria` · **SM019** · *COME MARIA* (strofe «Con il mio canto, dolce Signore…») |
| **Riga corrispondente** | «Con il mio canto dolce Signore» |
| **Similarità testi** | 013 vs SM019 ≈ **28,7%** (stesso incipit, struttura diversa) |
| **Note** | Nel catalogo attuale il testo è **solo** dentro *Come Maria*, non come canto autonomo «Come canto d’amore». |

---

### 4. Dove due o tre

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (entrambi) |
| **Backup – principale** | `dove-due-o-tre` · **LA75** · *DOVE DUE O TRE* |
| **Backup – varianti** | `dove-due-o-tre-versione-sammartinese` (102); `beatitudine-dove-due-o-tre` (103) |
| **Attuale** | `loreto-la-preghiera-di-gesu-e-la-nostra-g-castiglia` · **LR036** · *LA PREGHIERA DI GESU’ È LA NOSTRA* (G. Castiglia) |
| **Riga corrispondente** | «Dove due o tre sono riuniti nel mio nome» |
| **Similarità (backup)** | LA75 vs 102 ≈ 43%; LA75 vs 103 ≈ 67% |
| **Note** | Tre versioni nel vecchio file; in attuale una sola (Loreto/Castiglia). |

---

### 5. È / E la *mia* strada che porta a te

| Campo | Valore |
|-------|--------|
| **Esito** | **PARTIAL** (entrambi) |
| **Backup** | `resta-qui-con-noi-gen-r-in-do` · **SP168** · *Resta qui con noi* (Gen Rosso, in Do) |
| **Attuale** | `longarone-resta-qui-con-noi` · **LG012** · *RESTA QUI CON NOI* (Gen rosso) |
| **Riga trovata (non «mia»)** | «È la **tua** strada (2x) che porta a te» / «lungo la strada, Signor, che porta a te» |
| **Note** | **Nessuna occorrenza** di «mia strada che porta a te» nel corpus. Probabile confusione con il ritornello di *Resta qui con noi*. La versione **LG012** in catalogo attuale è **troncata**: manca l’intera sezione con le strofe «È la tua strada…» presente in **SP168** nel backup. |

---

### 6. Evenu shalom / Evvenu shalom / Shalom

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (backup) · **NOT FOUND** (attuale) |
| **Hit nel backup** | |
| | `evenu-shalom-alejem` · **LA71** · *EVENU SHALOM ALEJEM* — «Evenu shalom alejem…» |
| | `shalom-beny-conte-g-ferrante` · **074** · *Shalom* — «Shalom, shalom, shalom pace a Te» |
| | `evenu-shaolm` · **295** — titolo affine, testo da verificare |
| | `speranze-di-pace-gen-rosso-in-re` · **SP095** — strofa Evenu shalom |
| **Similarità testi** | LA71 vs 074 ≈ 27%; LA71 vs SP095 ≈ 32% (canti distinti sul tema pace) |
| **Note** | Assenti da `catalogo-sl.ts`. |

---

### 7. Guardaci Tu Signore siamo tuoi

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (backup) · **PARTIAL** (attuale) |
| **Backup** | `le-mani-alzate` · **LA145** · *LE MANI ALZATE* |
| **Righe corrispondenti (backup)** | «Guardaci Tu Signore siamo tuo**i**»; «Guidaci / Formaci / Usaci Tu Signore siamo tuoi» |
| **Attuale** | Brano offertorio combinato (es. *Benedici, o Signore*): «Guardaci Tu Signore, **nel tuo amore**» — **non** «siamo tuoi» |
| **Note** | Frase esatta solo nel vecchio catalogo (LA145). In attuale compare «siamo tuoi» in altro contesto non collegato a questa preghiera. |

---

### 8. Ma il vostro posto è là / è là

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (entrambi) |
| **Backup** | `la-tenda-claudio-chieffo` · **290** · *La tenda* (Claudio Chieffo) — testo completo in lyrics |
| **Backup / attuale** | `seminario-ma-il-vostro-posto` · **SM032** · *MA IL VOSTRO POSTO* — ritornello anche in note `[RIT. …]` |
| **Riga corrispondente** | «Ma il vostro posto è là, là in mezzo a loro» |
| **Note** | Due entry nel vecchio file (stesso Vangelo, arrangiamenti diversi). |

---

### 9. Madonna nera

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (backup, solo testo) · **NOT FOUND** (attuale) |
| **Backup** | `in-me-cose-grandi-rns-in-re` · **SP242** · titolo: *in me cose grandi* (rns, in Re) |
| **Riga corrispondente** | `[RIT. MADONNA, MADONNA NERA]` · «Oh! Lascia Madonna Nera» |
| **Note** | Il riferimento è **incorporato** in un canto con titolo diverso; non esiste voce «Madonna Nera» nel catalogo attuale. |

---

### 10. Madre io vorrei

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (entrambi) |
| **Backup** | `madre-io-vorrei-pierangelo-sequeri` · **192** · *Madre io vorrei [Pierangelo Sequeri]* |
| **Backup – secondario** | `vivere-dentro-gen-verde-gratitudine` (SP236) — ripresa «Madre io vorrei» (~63% sim. con 192) |
| **Attuale** | `wish-madre-io-vorrei-pierangelo-sequeri-sequeri` · **WL018** · stesso titolo/autore |
| **Riga corrispondente** | «Io vorrei tanto parlare con Te» (incipit) |
| **Note** | Stesso brano Sequeri; id/code diversi tra backup e wishlist attuale. |

---

### 11. Quanto amore chiede questa lunga attesa

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (entrambi) |
| **Backup – con strofa esatta** | `longarone-symbolum-80` · **LG025** · *SYMBOLUM '80* |
| **Backup – titoli affini** | `longarone-sono-grazie` (LG022); `symbolum-77-pa-sequeri` (SP127) |
| **Attuale** | LG025, LG022, LG024 (*TU SEI LA MIA VITA / SYMBOLUM 77*), LR040 (*OLTRE LA MEMORIA / Symbolum 80*) |
| **Riga corrispondente** | «Io so quanto amore chiede / questa lunga attesa / del tuo giorno, o Dio» |
| **Note** | La frase richiesta è la strofa centrale del *Symbolum ’80* (P. Sequeri), non un titolo a sé. |

---

### 12. Segni nuovi oggi nascono già

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (entrambi) |
| **Backup / attuale – principale** | `longarone-segni-nuovi` · **LG018** · *SEGNI NUOVI* |
| **Backup – variante** | `genrosso-mondo-senza-muri` · **GR033** · *Segni nuovi* (Gen Rosso) — testo quasi uguale (**≈97%** sim.) |
| **Riga corrispondente** | «E segni nuovi oggi nascono già» |
| **Note** | Nel vecchio file due schede quasi duplicate; in attuale solo LG018. |

---

### 13. Stasera sono a mani vuote o Dio

| Campo | Valore |
|-------|--------|
| **Esito** | **FOUND** (entrambi) |
| **Backup** | `a-mani-vuote` · **391** · *A mani vuote* |
| **Attuale** | `loreto-offertorio-stasera-sono-a-mani-vuote` · **LR042** · *OFFERTORIO - Stasera sono a mani vuote* |
| **Riga corrispondente** | «Stasera sono a mani vuote, o Dio» |
| **Note** | Stesso testo offertorio; nomenclatura diversa (Loreto in attuale). |

---

## Canti assenti dal catalogo attuale (da vecchio backup)

Se serve reimportare dal backup **2026-06-02**, questi sono i candidati più netti rispetto alle query:

1. **CAMMINIAMO SULLA STRADA** (LA45)  
2. **EVENU SHALOM ALEJEM** (LA71) e altre versioni *Shalom* (074, 295, SP095)  
3. **Madonna Nera** (strofe dentro SP242 — valutare estrazione o nuova scheda)  
4. **LE MANI ALZATE** / «Guardaci… siamo tuoi» (LA145) — in attuale solo versione parziale diversa  
5. **Resta qui con noi** — sezione «È la tua strada…» (SP168 completa vs LG012 troncata)

---

*Report generato automaticamente; nessuna modifica al catalogo.*
