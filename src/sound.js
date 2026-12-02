let audioContext = null;
let noiseBuffer = null;
let desiredMusicMode = "normal";
let musicMode = null;
let musicBus = null;
let musicTimer = null;
let musicGeneration = 0;
let chopinScorePromise = null;
let beethovenScorePromise = null;
let haydnAudioPromise = null;
let crowdCheerPromise = null;
let pianoWave = null;
const musicSources = new Set();
const musicLookAhead = 1;
const musicScheduleInterval = 200;

function initializeAudio() {
  if (!window.AudioContext) return false;

  audioContext ??= new window.AudioContext();
  if (audioContext.state === "suspended") {
    void audioContext.resume().then(() => {
      startBackgroundMusic(desiredMusicMode);
    });
  } else {
    startBackgroundMusic(desiredMusicMode);
  }
  return true;
}

function getNoiseBuffer() {
  if (!noiseBuffer) {
    const duration = 0.7;
    const buffer = audioContext.createBuffer(
      1,
      Math.ceil(audioContext.sampleRate * duration),
      audioContext.sampleRate
    );
    const samples = buffer.getChannelData(0);
    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = Math.random() * 2 - 1;
    }
    noiseBuffer = buffer;
  }
  return noiseBuffer;
}

export function activateBackgroundMusic() {
  if (!initializeAudio()) return;
  void loadCrowdCheerAudio().catch((error) => {
    console.error("Could not load the 5-skip crowd cheer sound.", error);
  });
}

export function updateBackgroundMusic(elevenBackActive, revolutionActive) {
  desiredMusicMode = getBackgroundMusicMode(elevenBackActive, revolutionActive);
  if (audioContext?.state === "running") {
    startBackgroundMusic(desiredMusicMode);
  }
}

export function getBackgroundMusicMode(elevenBackActive, revolutionActive) {
  return elevenBackActive
    ? "tense"
    : revolutionActive
      ? "revolution"
      : "normal";
}

export function playCardSound(revolution = false) {
  if (!initializeAudio()) return;

  const buffer = getNoiseBuffer();
  const now = audioContext.currentTime;
  if (revolution) {
    playRevolutionSound(now, buffer);
    return;
  }

  const source = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const volume = audioContext.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1100, now);
  filter.frequency.exponentialRampToValueAtTime(2600, now + 0.07);
  filter.Q.setValueAtTime(0.7, now);
  volume.gain.setValueAtTime(0.0001, now);
  volume.gain.linearRampToValueAtTime(0.16, now + 0.012);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  source.connect(filter);
  filter.connect(volume);
  volume.connect(audioContext.destination);
  source.start(now);
  source.stop(now + 0.18);
}

export function playFiveSkipSound() {
  if (!initializeAudio()) return;

  loadCrowdCheerAudio().then((buffer) => {
    const now = audioContext.currentTime;
    const source = audioContext.createBufferSource();
    const volume = audioContext.createGain();
    source.buffer = buffer;
    volume.gain.setValueAtTime(0.45, now);
    volume.gain.setValueAtTime(0.45, now + 1.25);
    volume.gain.linearRampToValueAtTime(0.0001, now + 1.45);
    source.connect(volume);
    volume.connect(audioContext.destination);
    source.onended = () => {
      source.disconnect();
      volume.disconnect();
    };
    source.start(now, 0, 1.45);
  }).catch((error) => {
    console.error("Could not play the 5-skip crowd cheer sound.", error);
  });
}

export function playVictorySound() {
  if (!initializeAudio()) return;
  const now = audioContext.currentTime;
  const buffer = getNoiseBuffer();
  const crack = audioContext.createBufferSource();
  const crackFilter = audioContext.createBiquadFilter();
  const crackVolume = audioContext.createGain();
  crack.buffer = buffer;
  crackFilter.type = "highpass";
  crackFilter.frequency.setValueAtTime(1400, now);
  crackVolume.gain.setValueAtTime(0.0001, now);
  crackVolume.gain.linearRampToValueAtTime(0.34, now + 0.008);
  crackVolume.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
  crack.connect(crackFilter);
  crackFilter.connect(crackVolume);
  crackVolume.connect(audioContext.destination);
  crack.start(now);
  crack.stop(now + 0.18);

  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((frequency, index) => {
    const tone = audioContext.createOscillator();
    const toneVolume = audioContext.createGain();
    const start = now + 0.12 + index * 0.11;
    tone.type = "triangle";
    tone.frequency.setValueAtTime(frequency, start);
    toneVolume.gain.setValueAtTime(0.0001, start);
    toneVolume.gain.linearRampToValueAtTime(0.16, start + 0.025);
    toneVolume.gain.exponentialRampToValueAtTime(0.0001, start + 0.42);
    tone.connect(toneVolume);
    toneVolume.connect(audioContext.destination);
    tone.start(start);
    tone.stop(start + 0.44);
  });

  loadCrowdCheerAudio().then((cheerBuffer) => {
    const cheer = audioContext.createBufferSource();
    const cheerVolume = audioContext.createGain();
    cheer.buffer = cheerBuffer;
    cheerVolume.gain.setValueAtTime(0.0001, now + 0.28);
    cheerVolume.gain.linearRampToValueAtTime(0.38, now + 0.42);
    cheerVolume.gain.setValueAtTime(0.38, now + 1.8);
    cheerVolume.gain.linearRampToValueAtTime(0.0001, now + 2.35);
    cheer.connect(cheerVolume);
    cheerVolume.connect(audioContext.destination);
    cheer.start(now + 0.28);
  }).catch((error) => {
    console.error("Could not play the victory cheer sound.", error);
  });
}

function playRevolutionSound(now, buffer) {
  const bass = audioContext.createOscillator();
  const bassVolume = audioContext.createGain();
  bass.type = "sine";
  bass.frequency.setValueAtTime(92, now);
  bass.frequency.exponentialRampToValueAtTime(34, now + 0.95);
  bassVolume.gain.setValueAtTime(0.0001, now);
  bassVolume.gain.linearRampToValueAtTime(0.42, now + 0.018);
  bassVolume.gain.exponentialRampToValueAtTime(0.0001, now + 1.02);
  bass.connect(bassVolume);
  bassVolume.connect(audioContext.destination);
  bass.start(now);
  bass.stop(now + 1.04);

  const tone = audioContext.createOscillator();
  const toneFilter = audioContext.createBiquadFilter();
  const toneVolume = audioContext.createGain();
  tone.type = "triangle";
  tone.frequency.setValueAtTime(156, now);
  tone.frequency.exponentialRampToValueAtTime(52, now + 0.72);
  toneFilter.type = "lowpass";
  toneFilter.frequency.setValueAtTime(620, now);
  toneFilter.frequency.exponentialRampToValueAtTime(100, now + 0.8);
  toneVolume.gain.setValueAtTime(0.0001, now);
  toneVolume.gain.linearRampToValueAtTime(0.14, now + 0.025);
  toneVolume.gain.exponentialRampToValueAtTime(0.0001, now + 0.86);
  tone.connect(toneFilter);
  toneFilter.connect(toneVolume);
  toneVolume.connect(audioContext.destination);
  tone.start(now);
  tone.stop(now + 0.88);

  const source = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const volume = audioContext.createGain();
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(1800, now);
  filter.frequency.exponentialRampToValueAtTime(120, now + 0.62);
  volume.gain.setValueAtTime(0.0001, now);
  volume.gain.linearRampToValueAtTime(0.2, now + 0.012);
  volume.gain.exponentialRampToValueAtTime(0.0001, now + 0.7);
  source.connect(filter);
  filter.connect(volume);
  volume.connect(audioContext.destination);
  source.start(now);
  source.stop(now + 0.72);
}

function startBackgroundMusic(mode) {
  if (
    !audioContext ||
    audioContext.state !== "running" ||
    (mode === musicMode && musicBus)
  ) {
    return;
  }

  if (musicTimer !== null) {
    window.clearTimeout(musicTimer);
    musicTimer = null;
  }
  const generation = ++musicGeneration;
  const now = audioContext.currentTime;
  stopMusicSources(now);
  if (musicBus) {
    musicBus.disconnect();
  }

  musicMode = mode;
  musicBus = audioContext.createGain();
  musicBus.gain.setValueAtTime(0.52, now);
  musicBus.connect(audioContext.destination);

  if (mode === "normal") {
    scheduleHaydnAndante(generation, musicBus);
  } else if (mode === "tense") {
    scheduleBeethovenFifth(generation, musicBus);
  } else {
    scheduleChopinEtude(generation, musicBus);
  }
}

function scheduleChopinEtude(generation, destination) {
  loadChopinScore().then((score) => {
    if (generation !== musicGeneration || musicMode !== "revolution") return;

    scheduleScore(
      generation,
      "revolution",
      score,
      destination,
      (note) => 0.11
    );
  }).catch((error) => {
    if (generation !== musicGeneration || musicMode !== "revolution") return;
    console.error("Could not load Chopin's Revolutionary Etude MIDI.", error);
  });
}

// Mutopia-2017/11/05-941: Beethoven, Symphony No. 5, first movement (public domain).
function scheduleBeethovenFifth(generation, destination) {
  loadBeethovenScore().then((score) => {
    if (generation !== musicGeneration || musicMode !== "tense") return;

    scheduleScore(
      generation,
      "tense",
      score,
      destination,
      (note) => note.channel === 2 ? 0.1 : 0.008
    );
  }).catch((error) => {
    if (generation !== musicGeneration || musicMode !== "tense") return;
    console.error("Could not load Beethoven's Fifth Symphony MIDI.", error);
  });
}

function scheduleScore(
  generation,
  mode,
  score,
  destination,
  peakForNote,
  notes = [...score.notes].sort((a, b) => a.start - b.start),
  loopStartAt = audioContext.currentTime + 0.02,
  nextNote = 0
) {
  if (generation !== musicGeneration || musicMode !== mode) return;

  const scheduleUntil = audioContext.currentTime + musicLookAhead;
  while (true) {
    while (
      nextNote < notes.length &&
      loopStartAt + notes[nextNote].start <= scheduleUntil
    ) {
      const note = notes[nextNote];
      schedulePianoNote(
        note,
        loopStartAt + note.start,
        destination,
        peakForNote(note)
      );
      nextNote += 1;
    }
    if (nextNote < notes.length) break;
    loopStartAt += score.duration;
    nextNote = 0;
  }

  musicTimer = window.setTimeout(
    () => scheduleScore(
      generation,
      mode,
      score,
      destination,
      peakForNote,
      notes,
      loopStartAt,
      nextNote
    ),
    musicScheduleInterval
  );
}

// 1929 recording from Internet Archive item Haydn_Symphony_No_94_Surprise,
// marked public domain; this file is the Andante excerpt (369.7–771.2 seconds).
function scheduleHaydnAndante(generation, destination) {
  loadHaydnAudio().then((buffer) => {
    if (generation !== musicGeneration || musicMode !== "normal") return;

    const source = audioContext.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(destination);
    source.onended = () => {
      musicSources.delete(source);
      source.disconnect();
    };
    musicSources.add(source);
    source.start(audioContext.currentTime);
  }).catch((error) => {
    if (generation !== musicGeneration || musicMode !== "normal") return;
    console.error("Could not load Haydn's Surprise Symphony recording.", error);
  });
}

function loadBeethovenScore() {
  beethovenScorePromise ??= fetch(
    new URL("../assets/beethoven-symphony5-1.mid", import.meta.url)
  ).then((response) => {
    if (!response.ok) {
      throw new Error(`MIDI request failed with status ${response.status}`);
    }
    return response.arrayBuffer();
  }).then(parseMidiFile);
  return beethovenScorePromise;
}

function loadHaydnAudio() {
  haydnAudioPromise ??= fetch(
    new URL("../assets/haydn-surprise-andante.mp3", import.meta.url)
  ).then((response) => {
    if (!response.ok) {
      throw new Error(`Audio request failed with status ${response.status}`);
    }
    return response.arrayBuffer();
  }).then((buffer) => audioContext.decodeAudioData(buffer));
  return haydnAudioPromise;
}

function loadCrowdCheerAudio() {
  crowdCheerPromise ??= fetch(
    new URL("../assets/crowd-yay.mp3", import.meta.url)
  ).then((response) => {
    if (!response.ok) {
      throw new Error(`Audio request failed with status ${response.status}`);
    }
    return response.arrayBuffer();
  }).then((buffer) => audioContext.decodeAudioData(buffer));
  return crowdCheerPromise;
}

function loadChopinScore() {
  chopinScorePromise ??= fetch(
    new URL("../assets/chopin-revolutionary.mid", import.meta.url)
  ).then((response) => {
    if (!response.ok) {
      throw new Error(`MIDI request failed with status ${response.status}`);
    }
    return response.arrayBuffer();
  }).then(parseMidiFile);
  return chopinScorePromise;
}

function schedulePianoNote(note, startAt, destination, peakScale = 0.11) {
  const oscillator = audioContext.createOscillator();
  const volume = audioContext.createGain();
  const pan = audioContext.createStereoPanner();
  const duration = Math.max(0.035, note.end - note.start);
  const attack = Math.min(0.008, duration * 0.3);
  const decayAt = startAt + Math.max(attack + 0.001, duration * 0.62);
  const peak = peakScale * (note.velocity / 127) ** 1.5;

  if (!pianoWave) {
    pianoWave = audioContext.createPeriodicWave(
      new Float32Array(8),
      new Float32Array([0, 1, 0.48, 0.22, 0.12, 0.07, 0.035, 0.018])
    );
  }
  oscillator.setPeriodicWave(pianoWave);
  oscillator.frequency.setValueAtTime(
    440 * 2 ** ((note.pitch - 69) / 12),
    startAt
  );
  pan.pan.setValueAtTime(note.channel === 0 ? 0.14 : -0.14, startAt);
  volume.gain.setValueAtTime(0.0001, startAt);
  volume.gain.linearRampToValueAtTime(peak, startAt + attack);
  volume.gain.exponentialRampToValueAtTime(
    Math.max(0.0001, peak * 0.22),
    decayAt
  );
  volume.gain.exponentialRampToValueAtTime(
    0.0001,
    startAt + duration
  );
  oscillator.connect(volume);
  volume.connect(pan);
  pan.connect(destination);
  oscillator.onended = () => {
    musicSources.delete(oscillator);
    oscillator.disconnect();
    volume.disconnect();
    pan.disconnect();
  };
  musicSources.add(oscillator);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
}

function stopMusicSources(now) {
  for (const source of musicSources) {
    source.stop(now);
  }
}

function scheduleNote(
  midiNote,
  startAt,
  duration,
  type,
  peak,
  destination,
  { filterFrequency = null, attack = 0.018 } = {}
) {
  const oscillator = audioContext.createOscillator();
  const volume = audioContext.createGain();
  const filter = filterFrequency === null
    ? null
    : audioContext.createBiquadFilter();
  oscillator.type = type;
  oscillator.frequency.setValueAtTime(
    440 * 2 ** ((midiNote - 69) / 12),
    startAt
  );
  if (filter) {
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(filterFrequency, startAt);
    oscillator.connect(filter);
    filter.connect(volume);
  } else {
    oscillator.connect(volume);
  }
  volume.gain.setValueAtTime(0.0001, startAt);
  volume.gain.linearRampToValueAtTime(peak, startAt + attack);
  volume.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  volume.connect(destination);
  oscillator.onended = () => {
    oscillator.disconnect();
    filter?.disconnect();
    volume.disconnect();
  };
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
}

function scheduleNormalPhrase(startAt, beat, destination) {
  const chords = [
    [60, 64, 67, 71, 74],
    [57, 60, 64, 67, 72],
    [53, 57, 60, 64, 69],
    [55, 59, 62, 65, 69]
  ];
  const roots = [36, 33, 29, 31];
  const bassSteps = [0, 7, 12, 7, 4, 7, 12, 7];
  const melody = [
    76, null, 79, 81, null, 83, 79, null
  ];

  for (let bar = 0; bar < 4; bar += 1) {
    const barStart = startAt + bar * beat * 4;
    for (const beatOffset of [0, 1.5, 2.75]) {
      chords[bar].forEach((note, index) => {
        scheduleNote(
          note,
          barStart + beat * beatOffset + index * 0.009,
          0.3,
          "triangle",
          0.032,
          destination
        );
      });
    }
    if (bar === 1) {
      chords[bar].forEach((note, index) => {
        scheduleNote(
          note + 12,
          barStart + beat * 3 + index * 0.01,
          0.48,
          "triangle",
          0.058,
          destination
        );
      });
      scheduleNoise(barStart + beat * 3, 0.18, destination, 2600, 0.045);
    }
    for (let step = 0; step < 8; step += 1) {
      scheduleNote(
        roots[bar] + bassSteps[step],
        barStart + beat * step / 2,
        0.2,
        "triangle",
        0.035,
        destination,
        { filterFrequency: 650 }
      );
    }
    melody.forEach((note, index) => {
      if (note !== null) {
        scheduleNote(
          note,
          barStart + beat * index / 2,
          0.23,
          "sine",
          0.026,
          destination
        );
      }
    });
  }
}

function scheduleTensePhrase(startAt, beat, destination) {
  const bassLine = [38, 38, 41, 38, 45, 41, 38, 34];
  const pads = [
    [50, 57, 62, 65],
    [51, 58, 63, 66],
    [53, 60, 65, 68],
    [49, 56, 61, 65]
  ];
  const stabs = [62, 61, 65, 64];
  const pulse = [74, 73, 69, 68, 77, 76, 72, 71];

  for (let bar = 0; bar < 4; bar += 1) {
    const barStart = startAt + bar * beat * 4;
    pads[bar].forEach((note, index) => {
      scheduleNote(
        note,
        barStart + index * 0.012,
        beat * 3.7,
        "sawtooth",
        0.018,
        destination,
        { filterFrequency: 700, attack: 0.12 }
      );
    });
    for (let step = 0; step < 4; step += 1) {
      for (let eighth = 0; eighth < 2; eighth += 1) {
        const index = bar * 2 + eighth;
        scheduleNote(
          bassLine[index],
          barStart + beat * (step + eighth / 2),
          beat * 0.28,
          "sawtooth",
          0.055,
          destination,
          { filterFrequency: 360 }
        );
        if (step % 2 === 1) {
          scheduleNote(
            pulse[index],
            barStart + beat * (step + eighth / 2),
            beat * 0.2,
            "triangle",
            0.017,
            destination
          );
        }
      }
    }
    for (const [index, beatOffset] of [0, 1.5, 2.75, 3.5].entries()) {
      scheduleNote(
        stabs[(bar + index) % stabs.length],
        barStart + beat * beatOffset,
        beat * 0.42,
        "sawtooth",
        0.024,
        destination,
        { filterFrequency: 900 }
      );
    }
    if (bar === 0 || bar === 2) {
      scheduleNoise(barStart, beat * 1.2, destination, 1600, 0.018);
    }
  }
}

function scheduleRevolutionPhrase(startAt, beat, destination) {
  const pads = [
    [52, 59, 64, 67, 71],
    [48, 55, 60, 64, 69],
    [50, 57, 62, 66, 69],
    [47, 54, 59, 63, 66]
  ];
  const bassLine = [40, 47, 36, 43, 38, 45, 35, 42];
  const motif = [76, null, 83, null, 81, 79, null, 76];

  for (let bar = 0; bar < 4; bar += 1) {
    const barStart = startAt + bar * beat * 4;
    pads[bar].forEach((note, index) => {
      scheduleNote(
        note,
        barStart + index * 0.05,
        beat * 3.8,
        "sawtooth",
        0.018,
        destination,
        { filterFrequency: 720, attack: 0.42 }
      );
    });
    for (let step = 0; step < 2; step += 1) {
      scheduleNote(
        bassLine[bar * 2 + step],
        barStart + beat * step * 2,
        beat * 1.5,
        "sine",
        step === 0 ? 0.038 : 0.025,
        destination
      );
    }
    motif.forEach((note, index) => {
      if (note !== null) {
        scheduleNote(
          note,
          barStart + beat * index / 2,
          beat * 0.72,
          "sawtooth",
          0.015,
          destination,
          { filterFrequency: 1100, attack: 0.08 }
        );
      }
    });
    if (bar % 2 === 0) {
      scheduleNoise(barStart, beat * 0.7, destination, 900, 0.018);
    }
  }
}

function scheduleNoise(startAt, duration, destination, cutoff, peak) {
  const source = audioContext.createBufferSource();
  const filter = audioContext.createBiquadFilter();
  const volume = audioContext.createGain();
  source.buffer = getNoiseBuffer();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, startAt);
  filter.frequency.exponentialRampToValueAtTime(
    Math.max(100, cutoff * 0.35),
    startAt + duration
  );
  volume.gain.setValueAtTime(0.0001, startAt);
  volume.gain.linearRampToValueAtTime(peak, startAt + 0.01);
  volume.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  source.connect(filter);
  filter.connect(volume);
  volume.connect(destination);
  source.onended = () => {
    source.disconnect();
    filter.disconnect();
    volume.disconnect();
  };
  source.start(startAt);
  source.stop(startAt + duration + 0.02);
}

// Mutopia-2018/05/15-743: public-domain score MIDI.
export function parseMidiFile(buffer) {
  const bytes = new Uint8Array(buffer);
  let offset = 0;
  const readText = (length) => {
    const text = String.fromCharCode(...bytes.subarray(offset, offset + length));
    offset += length;
    return text;
  };
  const readUint16 = () => {
    const value = (bytes[offset] << 8) | bytes[offset + 1];
    offset += 2;
    return value;
  };
  const readUint32 = () => {
    const value =
      bytes[offset] * 0x1000000 +
      (bytes[offset + 1] << 16) +
      (bytes[offset + 2] << 8) +
      bytes[offset + 3];
    offset += 4;
    return value;
  };
  const readVariableLength = (trackEnd) => {
    let value = 0;
    for (let count = 0; count < 4; count += 1) {
      if (offset >= trackEnd) throw new Error("Unexpected end of MIDI track");
      const byte = bytes[offset++];
      value = (value << 7) | (byte & 0x7f);
      if ((byte & 0x80) === 0) return value;
    }
    throw new Error("Invalid MIDI variable-length value");
  };

  if (readText(4) !== "MThd") throw new Error("Invalid MIDI header");
  const headerLength = readUint32();
  const format = readUint16();
  const trackCount = readUint16();
  const ticksPerBeat = readUint16();
  if (headerLength > 6) offset += headerLength - 6;
  if (format > 1 || ticksPerBeat === 0 || (ticksPerBeat & 0x8000) !== 0) {
    throw new Error("Unsupported MIDI format or time division");
  }

  const tempoEvents = [{ tick: 0, microsecondsPerBeat: 500000 }];
  const noteEvents = [];
  let maxTick = 0;
  let eventOrder = 0;

  for (let track = 0; track < trackCount; track += 1) {
    if (readText(4) !== "MTrk") throw new Error("Invalid MIDI track");
    const trackLength = readUint32();
    const trackEnd = offset + trackLength;
    let tick = 0;
    let runningStatus = null;
    while (offset < trackEnd) {
      tick += readVariableLength(trackEnd);
      maxTick = Math.max(maxTick, tick);
      let status = bytes[offset];
      if (status < 0x80) {
        if (runningStatus === null) {
          throw new Error("MIDI track has no running status");
        }
        status = runningStatus;
      } else {
        offset += 1;
        if (status < 0xf0) runningStatus = status;
      }

      if (status === 0xff) {
        const metaType = bytes[offset++];
        const size = readVariableLength(trackEnd);
        if (offset + size > trackEnd) {
          throw new Error("Invalid MIDI meta event length");
        }
        if (metaType === 0x51 && size === 3) {
          tempoEvents.push({
            tick,
            microsecondsPerBeat:
              (bytes[offset] << 16) |
              (bytes[offset + 1] << 8) |
              bytes[offset + 2]
          });
        }
        offset += size;
        if (metaType === 0x2f) break;
        continue;
      }

      if (status === 0xf0 || status === 0xf7) {
        const size = readVariableLength(trackEnd);
        offset += size;
        runningStatus = null;
        continue;
      }

      const command = status & 0xf0;
      const channel = status & 0x0f;
      const firstData = bytes[offset++];
      const secondData = command === 0xc0 || command === 0xd0
        ? 0
        : bytes[offset++];
      if (channel === 9) continue;

      if (command === 0x90 && secondData > 0) {
        noteEvents.push({
          tick,
          type: "on",
          channel,
          pitch: firstData,
          velocity: secondData,
          order: eventOrder++
        });
      } else if (
        command === 0x80 ||
        (command === 0x90 && secondData === 0)
      ) {
        noteEvents.push({
          tick,
          type: "off",
          channel,
          pitch: firstData,
          velocity: 0,
          order: eventOrder++
        });
      }
    }
    offset = trackEnd;
  }

  tempoEvents.sort((a, b) => a.tick - b.tick);
  noteEvents.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const secondsAtTick = (targetTick) => {
    let seconds = 0;
    let previousTick = 0;
    let tempo = 500000;
    for (const event of tempoEvents) {
      if (event.tick > targetTick) break;
      seconds +=
        ((event.tick - previousTick) / ticksPerBeat) *
        (tempo / 1_000_000);
      previousTick = event.tick;
      tempo = event.microsecondsPerBeat;
    }
    return seconds +
      ((targetTick - previousTick) / ticksPerBeat) *
        (tempo / 1_000_000);
  };

  const activeNotes = new Map();
  const notes = [];
  for (const event of noteEvents) {
    const key = `${event.channel}:${event.pitch}`;
    if (event.type === "on") {
      const pending = activeNotes.get(key) ?? [];
      pending.push(event);
      activeNotes.set(key, pending);
    } else {
      const pending = activeNotes.get(key);
      const start = pending?.shift();
      if (!start) continue;
      if (pending.length === 0) activeNotes.delete(key);
      notes.push({
        start: secondsAtTick(start.tick),
        end: secondsAtTick(event.tick),
        pitch: start.pitch,
        velocity: start.velocity,
        channel: start.channel
      });
    }
  }

  return {
    notes: notes.sort((a, b) => a.start - b.start),
    duration: secondsAtTick(maxTick)
  };
}
