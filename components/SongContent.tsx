import { Platform, StyleSheet, Text, View } from "react-native";

import { memo, useMemo } from "react";

import { useSettings, type SongViewMode } from "@/src/SettingsContext";

import { resolveBodyFont } from "@/src/fontFamily";

import type { AppColors } from "@/src/themeColors";

import { spacing } from "@/src/theme";

import type { Song, SongLine, LineType } from "@/src/types";

import { transposeChordLine } from "@/src/transpose";

import { fixItalianApostropheAccents } from "@/src/textNormalize";

import { buildAlignedChordLine, looksPreAligned, preserveChordSpaces } from "@/src/chordAlign";



type Props = {

  song: Song;

  fontSize: number;

  transposeSemis?: number;

  viewMode?: SongViewMode;

};



type DisplayBlock = { type: LineType; text: string };



type LineGroup =

  | { kind: "pair"; chords: string; lyrics: string }

  | { kind: "lyrics"; text: string }

  | { kind: "note"; text: string }

  | { kind: "chords"; text: string }

  | { kind: "spacer" };



const MONO_FONT = Platform.select({

  ios: "Menlo",

  android: "monospace",

  default: "ui-monospace, Menlo, Consolas, monospace",

});



function chordText(line: SongLine, transposeSemis: number): string {

  return line.type === "chords" && transposeSemis

    ? transposeChordLine(line.text, transposeSemis)

    : line.text;

}



/** Unisce righe consecutive dello stesso tipo: stesso aspetto, meno view native. */

function buildDisplayBlocks(lines: SongLine[], transposeSemis: number): DisplayBlock[] {

  const blocks: DisplayBlock[] = [];

  for (const line of lines) {

    let text = chordText(line, transposeSemis);

    if (line.type === "lyrics" || line.type === "note") {

      text = fixItalianApostropheAccents(text);

    }

    if (line.type === "lyrics" && text.trim() === "") {

      blocks.push({ type: "lyrics", text: "" });

      continue;

    }

    const last = blocks[blocks.length - 1];

    if (last && last.type === line.type && text !== "") {

      last.text = `${last.text}\n${text}`;

    } else {

      blocks.push({ type: line.type, text });

    }

  }

  return blocks;

}



function buildAlignedGroups(lines: SongLine[], transposeSemis: number): LineGroup[] {

  const groups: LineGroup[] = [];

  for (let i = 0; i < lines.length; i++) {

    const line = lines[i];

    if (line.type === "chords") {

      const rawChords = chordText(line, transposeSemis);

      const next = lines[i + 1];

      if (next?.type === "lyrics") {

        const lyrics = fixItalianApostropheAccents(next.text);

        groups.push({

          kind: "pair",

          chords: looksPreAligned(rawChords)
            ? rawChords
            : buildAlignedChordLine(rawChords, lyrics),

          lyrics,

        });

        i += 1;

        continue;

      }

      groups.push({ kind: "chords", text: rawChords });

      continue;

    }

    if (line.type === "note") {

      groups.push({ kind: "note", text: fixItalianApostropheAccents(line.text) });

      continue;

    }

    if (line.type === "lyrics" && line.text.trim() === "") {

      groups.push({ kind: "spacer" });

      continue;

    }

    groups.push({ kind: "lyrics", text: fixItalianApostropheAccents(line.text) });

  }

  return groups;

}



function SongContentInner({ song, fontSize, transposeSemis = 0, viewMode = "both" }: Props) {

  const { colors, fontFamilyId, isBold } = useSettings();

  const bodyFont = resolveBodyFont(fontFamilyId, isBold);

  const styles = useMemo(() => makeStyles(colors), [colors]);

  const aligned = Boolean(song.alignedChords);

  const chordSize = aligned ? fontSize : Math.round(fontSize * 0.72);

  const lyricSize = fontSize;

  const noteSize = Math.round(fontSize * 0.65);

  const textFontStyle = {

    fontFamily: bodyFont.fontFamily,

    fontWeight: bodyFont.fontWeight,

  } as const;

  const monoStyle = {

    fontFamily: MONO_FONT,

    ...(Platform.OS === "web" ? ({ whiteSpace: "pre" as const } as const) : {}),

  };



  const blocks = useMemo(() => {

    const all = buildDisplayBlocks(song.lines, transposeSemis);

    if (viewMode === "lyrics") return all.filter((b) => b.type === "lyrics" || b.type === "note");

    return all;

  }, [song.lines, transposeSemis, viewMode]);



  const alignedGroups = useMemo(() => {

    if (!aligned) return [];

    const groups = buildAlignedGroups(song.lines, transposeSemis);

    if (viewMode === "lyrics") {

      return groups.filter((g) => g.kind === "lyrics" || g.kind === "note" || g.kind === "spacer");

    }

    return groups;

  }, [aligned, song.lines, transposeSemis, viewMode]);



  if (aligned) {

    return (

      <View style={styles.wrap}>

        {alignedGroups.map((group, i) => {

          if (group.kind === "spacer") {

            return <View key={i} style={{ height: Math.round(lyricSize * 1.2) }} />;

          }

          if (group.kind === "pair") {

            return (

              <View key={i} style={styles.pair}>

                <Text

                  style={[

                    styles.alignedChords,

                    monoStyle,

                    { fontSize: chordSize, lineHeight: Math.round(chordSize * 1.3) },

                  ]}

                >

                  {preserveChordSpaces(group.chords)}

                </Text>

                <Text

                  style={[

                    styles.alignedLyrics,

                    monoStyle,

                    { fontSize: lyricSize, lineHeight: Math.round(lyricSize * 1.45) },

                  ]}

                >

                  {group.lyrics}

                </Text>

              </View>

            );

          }

          if (group.kind === "note") {

            return (

              <Text

                key={i}

                style={[styles.note, textFontStyle, { fontSize: noteSize, lineHeight: noteSize * 1.4 }]}

              >

                {group.text}

              </Text>

            );

          }

          if (group.kind === "chords") {

            return (

              <Text

                key={i}

                style={[

                  styles.alignedChords,

                  monoStyle,

                  { fontSize: chordSize, lineHeight: Math.round(chordSize * 1.3) },

                ]}

              >

                {preserveChordSpaces(group.text)}

              </Text>

            );

          }

          return (

            <Text

              key={i}

              style={[

                styles.alignedLyrics,

                monoStyle,

                { fontSize: lyricSize, lineHeight: Math.round(lyricSize * 1.45) },

              ]}

            >

              {group.text}

            </Text>

          );

        })}

      </View>

    );

  }



  return (

    <View style={styles.wrap}>

      {blocks.map((block, i) => {

        if (block.type === "chords") {

          return (

            <Text

              key={i}

              style={[styles.chords, { fontSize: chordSize, lineHeight: chordSize * 1.35 }]}

            >

              {block.text}

            </Text>

          );

        }

        if (block.type === "note") {

          return (

            <Text

              key={i}

              style={[

                styles.note,

                textFontStyle,

                { fontSize: noteSize, lineHeight: noteSize * 1.4 },

              ]}

            >

              {block.text}

            </Text>

          );

        }

        return (

          block.text.trim() === "" ? (

            <View key={i} style={{ height: Math.round(lyricSize * 1.2) }} />

          ) : (

          <Text

            key={i}

            style={[

              styles.lyrics,

              textFontStyle,

              { fontSize: lyricSize, lineHeight: lyricSize * 1.55 },

            ]}

          >

            {block.text}

          </Text>

          )

        );

      })}

    </View>

  );

}



export const SongContent = memo(SongContentInner);



function makeStyles(colors: AppColors) {

  return StyleSheet.create({

    wrap: { paddingBottom: spacing.xl },

    pair: { marginTop: spacing.sm, marginBottom: spacing.xs },

    alignedChords: {

      color: colors.chord,

      fontWeight: "700",

    },

    alignedLyrics: {

      color: colors.text,

      fontWeight: "500",

    },

    chords: {

      color: colors.chord,

      fontWeight: "700",

      ...(Platform.OS === "ios" ? { fontFamily: "Menlo" } : {}),

      letterSpacing: 0.5,

      marginTop: spacing.sm,

    },

    lyrics: {

      color: colors.text,

      fontWeight: "500",

      marginBottom: spacing.xs,

    },

    note: {

      color: colors.chordAlt,

      fontStyle: "italic",

      marginVertical: spacing.xs,

    },

  });

}


