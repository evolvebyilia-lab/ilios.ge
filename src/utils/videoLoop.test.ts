import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCrossfadeAlpha,
  computeLoopTiming,
  cosineEaseInOut,
  getStandbyIndex,
  resolveNextPlaylistStep,
  resolveNextStageStep,
  resolveNextTypingTransition,
  resolvePlaylistSrc,
  resolveStageStepSrc,
  type StageClipsConfig,
} from './videoLoop';

test('computeLoopTiming calculates crossfade window for 6s and 4s office clips', () => {
  const timing = computeLoopTiming(6.0, 0.9);
  assert.equal(timing.effectiveFade, 0.9);
  assert.ok(Math.abs(timing.triggerTime - 5.1) < 1e-9);

  const fourSec = computeLoopTiming(4.032, 0.9);
  assert.equal(fourSec.effectiveFade, 0.9);
  assert.ok(Math.abs(fourSec.triggerTime - 3.132) < 1e-9);

  const introTiming = computeLoopTiming(1.814, 0.9);
  assert.ok(Math.abs(introTiming.effectiveFade - 1.814 * 0.25) < 1e-9);
});

test('computeLoopTiming clamps fade window to 25% on short clips and handles invalid durations', () => {
  const shortTiming = computeLoopTiming(2.0, 0.9);
  assert.equal(shortTiming.effectiveFade, 0.5);
  assert.equal(shortTiming.triggerTime, 1.5);

  const invalidTiming = computeLoopTiming(Number.NaN, 0.9);
  assert.equal(invalidTiming.effectiveFade, 0);
  assert.equal(invalidTiming.triggerTime, Number.POSITIVE_INFINITY);
});

test('cosineEaseInOut produces smooth monotonic S-curve from 0 to 1', () => {
  assert.equal(cosineEaseInOut(-0.5), 0);
  assert.equal(cosineEaseInOut(0), 0);
  assert.ok(Math.abs(cosineEaseInOut(0.5) - 0.5) < 1e-9);
  assert.equal(cosineEaseInOut(1), 1);
  assert.equal(cosineEaseInOut(1.5), 1);
  assert.ok(cosineEaseInOut(0.25) < 0.25);
  assert.ok(cosineEaseInOut(0.75) > 0.75);
});

test('computeCrossfadeAlpha tracks incoming playback time safely', () => {
  assert.equal(computeCrossfadeAlpha(0, 0.9), 0);
  assert.ok(Math.abs(computeCrossfadeAlpha(0.45, 0.9) - 0.5) < 1e-9);
  assert.equal(computeCrossfadeAlpha(0.9, 0.9), 1);
  assert.equal(computeCrossfadeAlpha(1.2, 0.9), 1);
  assert.equal(computeCrossfadeAlpha(0.1, 0), 1);
});

test('getStandbyIndex alternates cleanly between decks 0 and 1', () => {
  assert.equal(getStandbyIndex(0), 1);
  assert.equal(getStandbyIndex(1), 0);
});

test('resolveNextPlaylistStep and resolvePlaylistSrc cycle 2x clip A then 1x clip B', () => {
  const playlist = ['clip-a.mp4', 'clip-a.mp4', 'clip-b.mp4'] as const;
  assert.equal(resolvePlaylistSrc(playlist, 0), 'clip-a.mp4');
  assert.equal(resolvePlaylistSrc(playlist, 1), 'clip-a.mp4');
  assert.equal(resolvePlaylistSrc(playlist, 2), 'clip-b.mp4');

  const s1 = resolveNextPlaylistStep(0, playlist.length);
  const s2 = resolveNextPlaylistStep(s1, playlist.length);
  const s3 = resolveNextPlaylistStep(s2, playlist.length);
  assert.equal(s1, 1);
  assert.equal(s2, 2);
  assert.equal(s3, 0);
  assert.equal(resolvePlaylistSrc(playlist, s3), 'clip-a.mp4');
});

test('resolveNextStageStep plays intro (-1) once then alternates 2x and 1x idle pattern', () => {
  const idle = ['a.mp4', 'a.mp4', 'b.mp4', 'a.mp4', 'b.mp4'] as const;
  assert.equal(resolveStageStepSrc(-1, 'intro.mp4', idle), 'intro.mp4');

  const step0 = resolveNextStageStep(-1, idle.length);
  assert.equal(step0, 0);
  assert.equal(resolveStageStepSrc(step0, 'intro.mp4', idle), 'a.mp4');

  const sequence: number[] = [];
  let cur = step0;
  for (let i = 0; i < 6; i++) {
    sequence.push(cur);
    cur = resolveNextStageStep(cur, idle.length);
  }
  assert.deepEqual(sequence, [0, 1, 2, 3, 4, 0]);
});

test('resolveNextStageStep plays multi-clip intro (-2 -> -1) then enters idle loop', () => {
  const intros = ['entry.mp4', 'greeting.mp4'] as const;
  const idle = ['a.mp4', 'a.mp4', 'b.mp4', 'a.mp4', 'b.mp4'] as const;

  assert.equal(resolveStageStepSrc(-2, intros, idle), 'entry.mp4');

  const stepGreeting = resolveNextStageStep(-2, idle.length);
  assert.equal(stepGreeting, -1);
  assert.equal(resolveStageStepSrc(stepGreeting, intros, idle), 'greeting.mp4');

  const stepIdle0 = resolveNextStageStep(stepGreeting, idle.length);
  assert.equal(stepIdle0, 0);
  assert.equal(resolveStageStepSrc(stepIdle0, intros, idle), 'a.mp4');

  const stepIdle1 = resolveNextStageStep(stepIdle0, idle.length);
  assert.equal(stepIdle1, 1);
  assert.equal(resolveStageStepSrc(stepIdle1, intros, idle), 'a.mp4');
});

test('resolveNextTypingTransition handles quick typing, long typing loop, resumed typing during out, and 1-in-3 alt clip', () => {
  const clips: StageClipsConfig = {
    entrySrc: 'entry.mp4',
    idlePlaylist: ['idle-a.mp4', 'idle-b.mp4'],
    typingInSrc: 'v1-look-laptop.mp4',
    typingLoopSrc: 'v2-laptop-loop.mp4',
    typingOutPrimarySrc: 'v3-look-up.mp4',
    typingOutAltSrc: 'v4-look-up-alt.mp4',
  };

  // Entry finishes while not typing -> idle[0]
  const tEntryToIdle = resolveNextTypingTransition('entry', 0, false, 0, clips);
  assert.equal(tEntryToIdle.nextState, 'idle');
  assert.equal(tEntryToIdle.src, 'idle-a.mp4');

  // Idle finishes while typing -> video 1 (typing_in)
  const tIdleToIn = resolveNextTypingTransition('idle', 0, true, 0, clips);
  assert.equal(tIdleToIn.nextState, 'typing_in');
  assert.equal(tIdleToIn.src, 'v1-look-laptop.mp4');

  // Video 1 finishes while STILL typing -> video 2 (typing_loop)
  const tInToLoop = resolveNextTypingTransition('typing_in', 0, true, 0, clips);
  assert.equal(tInToLoop.nextState, 'typing_loop');
  assert.equal(tInToLoop.src, 'v2-laptop-loop.mp4');

  // Video 2 loops while still typing
  const tLoopStay = resolveNextTypingTransition('typing_loop', 0, true, 0, clips);
  assert.equal(tLoopStay.nextState, 'typing_loop');
  assert.equal(tLoopStay.src, 'v2-laptop-loop.mp4');

  // Typing finishes -> 1st exit plays video 3
  const tOut1 = resolveNextTypingTransition('typing_loop', 0, false, 0, clips);
  assert.equal(tOut1.nextState, 'typing_out');
  assert.equal(tOut1.src, 'v3-look-up.mp4');
  assert.equal(tOut1.nextTypingOutCount, 1);

  // User resumes typing while video 3 is playing -> after video 3 finishes, goes straight back to video 1
  const tOutToIn = resolveNextTypingTransition('typing_out', 0, true, 1, clips);
  assert.equal(tOutToIn.nextState, 'typing_in');
  assert.equal(tOutToIn.src, 'v1-look-laptop.mp4');

  // 2nd exit plays video 3
  const tOut2 = resolveNextTypingTransition('typing_in', 0, false, 1, clips);
  assert.equal(tOut2.nextState, 'typing_out');
  assert.equal(tOut2.src, 'v3-look-up.mp4');
  assert.equal(tOut2.nextTypingOutCount, 2);

  // 3rd exit plays video 4 (1 out of 3 times)
  const tOut3 = resolveNextTypingTransition('typing_loop', 0, false, 2, clips);
  assert.equal(tOut3.nextState, 'typing_out');
  assert.equal(tOut3.src, 'v4-look-up-alt.mp4');
  assert.equal(tOut3.nextTypingOutCount, 3);

  // Typing out completes without further typing -> returns to next idle clip
  const tOutToIdle = resolveNextTypingTransition('typing_out', 0, false, 3, clips);
  assert.equal(tOutToIdle.nextState, 'idle');
  assert.equal(tOutToIdle.nextIdleStep, 1);
  assert.equal(tOutToIdle.src, 'idle-b.mp4');
});

