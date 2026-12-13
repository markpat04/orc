/*
Copyright 2019 Google LLC

Licensed to the Apache Software Foundation (ASF) under one
or more contributor license agreements. See the NOTICE file
distributed with this work for additional information
regarding copyright ownership. The ASF licenses this file
to you under the Apache License, Version 2.0 (the
"License"); you may not use this file except in compliance
with the License. You may obtain a copy of the License at

  http://www.apache.org/licenses/LICENSE-2.0

Unless required by applicable law or agreed to in writing,
software distributed under the License is distributed on an
"AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY
KIND, either express or implied. See the License for the
specific language governing permissions and limitations
under the License.

Modified for ORC: typed adaptation of the upstream score to four section buses.
Source: googlecreativelab/semi-conductor, commit
c8cb1a3bb29b045c7a9e1140d6b347b0e36b7d36, src/assets/song.json.
The unmodified JSON is preserved beside this adapter. All 701 events from five
source tracks are retained. "string ensemble 1" shares the violin section bus;
the other tracks retain their own buses. Original samples are not supplied in
the source repo, so the synthesizer does not reproduce their original timbres.
*/
import source from "./upstream-song.json";
import type { Piece, ScoreNote, SectionId } from "../../score";

const sectionMap: Record<string, SectionId | undefined> = {
  violin: "violin",
  "string ensemble 1": "violin",
  viola: "viola",
  cello: "cello",
  contrabass: "bass",
};
const beatsPerSecond = source.header.bpm / 60;
const notes: ScoreNote[] = source.tracks
  .flatMap((track) => {
    const section = sectionMap[track.instrument];
    if (!section) return [];
    return track.notes.map((note) => ({
      section,
      midi: note.midi,
      beat: note.time * beatsPerSecond,
      duration: note.duration * beatsPerSecond,
    }));
  })
  .sort((a, b) => a.beat - b.beat);

export const UPSTREAM_PIECE: Piece = {
  id: "semi-conductor-mozart",
  title: "Eine Kleine Nachtmusik · Semi-Conductor",
  composer: "Mozart · Google Creative Lab arrangement · Apache-2.0",
  bpm: source.header.bpm,
  beatsPerBar: source.header.timeSignature[0],
  totalBeats: Math.round(source.duration * beatsPerSecond),
  notes,
};
