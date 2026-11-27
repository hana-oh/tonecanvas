/**
 * BlendResultBlob — Interactive watercolor mixing palette.
 * When slider changes: paint drop falls → brush appears from top-right → mixes → disappears.
 */

import React, { useRef, useEffect, useState } from 'react';
import { toneToHex, type ToneValues } from '../watercolor/lib/toneToColor';
import { withAlpha } from '../../engine/watercolorEngine';
import { seededRandom, hashString } from '../watercolor/lib/colorUtils';
import { TONE_AXES, type ToneAxisId } from '../../constants/pigments';
import { mixPaintColors, lerpHexColor } from './paintMixing';
import { toneToAllGradientColors } from '../../engine/pigmentMixer';

interface AnimationState {
  phase: 'drop' | 'splash' | 'brushEnter' | 'mix' | 'brushExit' | 'idle';
  dropColor: string;
  oldColor: string;
  targetColor: string;
  progress: number;
  startTime: number;
}

interface WaterAnimState {
  phase: 'idle' | 'waterDrop' | 'drying';
  progress: number;
  startTime: number;
  oldColor: string;
  targetColor: string;
  dropCount: number; // How many drops to show based on water delta
}

export const BlendResultBlob: React.FC<{
  tone: ToneValues;
  size?: number;
  waterAmount?: number;
}> = ({ tone, size = 100, waterAmount = 0.5 }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const prevToneRef = useRef<ToneValues | null>(null);
  const prevWaterRef = useRef<number>(waterAmount);
  const [displayedColor, setDisplayedColor] = useState<string>(() => toneToHex(tone, waterAmount));

  const [anim, setAnim] = useState<AnimationState>({
    phase: 'idle',
    dropColor: '#888',
    oldColor: '#888',
    targetColor: '#888',
    progress: 0,
    startTime: 0,
  });
  const [waterAnim, setWaterAnim] = useState<WaterAnimState>({
    phase: 'idle',
    progress: 0,
    startTime: 0,
    oldColor: '#888',
    targetColor: '#888',
    dropCount: 1,
  });
  const animFrameRef = useRef<number>(0);
  const waterAnimFrameRef = useRef<number>(0);

  const targetHex = toneToHex(tone, waterAmount);

  // Detect water amount changes
  useEffect(() => {
    const prevWater = prevWaterRef.current;
    const delta = waterAmount - prevWater;

    if (Math.abs(delta) > 0.02 && waterAnim.phase === 'idle') {
      const oldColor = displayedColor;
      const newTargetColor = toneToHex(tone, waterAmount);

      if (delta > 0) {
        // Water increased - show water drops based on amount added
        // More water = more drops (1-5 drops)
        const dropCount = Math.min(5, Math.max(1, Math.ceil(delta * 10)));
        setWaterAnim({
          phase: 'waterDrop',
          progress: 0,
          startTime: Date.now(),
          oldColor,
          targetColor: newTargetColor,
          dropCount,
        });
      } else {
        // Water decreased - show drying effect, color concentrates
        setWaterAnim({
          phase: 'drying',
          progress: 0,
          startTime: Date.now(),
          oldColor,
          targetColor: newTargetColor,
          dropCount: 1,
        });
      }
    }

    prevWaterRef.current = waterAmount;
  }, [waterAmount, waterAnim.phase, displayedColor, tone]);

  // Water animation loop
  useEffect(() => {
    if (waterAnim.phase === 'idle') return;

    // Duration scales with drop count (more drops = longer animation)
    const baseDuration = waterAnim.phase === 'waterDrop' ? 400 : 800;
    const duration = waterAnim.phase === 'waterDrop'
      ? baseDuration + (waterAnim.dropCount - 1) * 250  // Each extra drop adds time
      : baseDuration;

    const animate = () => {
      const elapsed = Date.now() - waterAnim.startTime;
      const progress = Math.min(1, elapsed / duration);

      if (progress < 1) {
        setWaterAnim(prev => ({ ...prev, progress }));
        waterAnimFrameRef.current = requestAnimationFrame(animate);
      } else {
        // Animation complete - update displayed color to target
        setDisplayedColor(waterAnim.targetColor);
        setWaterAnim({ phase: 'idle', progress: 0, startTime: 0, oldColor: '#888', targetColor: '#888', dropCount: 1 });
      }
    };

    waterAnimFrameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(waterAnimFrameRef.current);
  }, [waterAnim.phase, waterAnim.startTime, waterAnim.targetColor, waterAnim.dropCount]);

  // Canvas sized for circular blob with dish
  const canvasWidth = size * 2.2;
  const canvasHeight = size * 2.45;

  // Detect slider changes
  useEffect(() => {
    if (!prevToneRef.current) {
      prevToneRef.current = { ...tone };
      return;
    }

    const prev = prevToneRef.current;
    let changedAxis: ToneAxisId | null = null;

    for (const axis of TONE_AXES) {
      if (Math.abs(prev[axis.id] - tone[axis.id]) > 0.01) {
        changedAxis = axis.id;
        break;
      }
    }

    if (changedAxis && anim.phase === 'idle') {
      const axis = TONE_AXES.find(a => a.id === changedAxis);
      if (axis) {
        const value = tone[changedAxis];
        const dropColor = lerpHexColor(
          axis.sliderTrackGradient[0],
          axis.sliderTrackGradient[1],
          value
        );

        setAnim({
          phase: 'drop',
          dropColor,
          oldColor: displayedColor,
          targetColor: targetHex,
          progress: 0,
          startTime: Date.now(),
        });
      }
    }

    prevToneRef.current = { ...tone };
  }, [tone, anim.phase, displayedColor, targetHex]);

  // Animation state machine
  useEffect(() => {
    if (anim.phase === 'idle') return;

    const durations: Record<string, number> = {
      drop: 400,
      splash: 300,
      brushEnter: 350,
      mix: 1800,  // Longer, more relaxed watercolor mixing
      brushExit: 400,
    };

    const animate = () => {
      const elapsed = Date.now() - anim.startTime;
      const duration = durations[anim.phase] || 500;
      const progress = Math.min(1, elapsed / duration);

      if (progress < 1) {
        setAnim(prev => ({ ...prev, progress }));
        animFrameRef.current = requestAnimationFrame(animate);
      } else {
        const nextPhase: Record<string, AnimationState['phase']> = {
          drop: 'splash',
          splash: 'brushEnter',
          brushEnter: 'mix',
          mix: 'brushExit',
          brushExit: 'idle',
        };
        const next = nextPhase[anim.phase];

        if (next === 'idle') {
          // Final color = official toneToHex calculation (not RYB animation result)
          setDisplayedColor(anim.targetColor);
        }

        if (next) {
          setAnim(prev => ({
            ...prev,
            phase: next,
            progress: 0,
            startTime: Date.now(),
          }));
        }
      }
    };

    animFrameRef.current = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(animFrameRef.current);
  }, [anim.phase, anim.startTime, anim.targetColor]);

  // Render
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = canvasWidth * dpr;
    canvas.height = canvasHeight * dpr;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, canvasWidth, canvasHeight);

    // Puddle - circular, like a watercolor palette well
    const puddleCx = canvasWidth / 2;
    // Keep the blob slightly higher so the dish gets more usable room at the bottom.
    const puddleCy = canvasWidth / 2 - size * 0.05;

    // Water amount affects blob size (surface tension effect)
    // More water = bigger, more rounded blob
    const waterSizeMultiplier = 0.8 + waterAmount * 0.15; // 0.8 to 0.95
    const puddleR = size * 0.85 * waterSizeMultiplier;

    // Brush enters from top-right - BIGGER brush
    const brushStartX = canvasWidth + 15;
    const brushStartY = -15;
    const brushMixX = puddleCx;
    const brushMixY = puddleCy;

    // Track brush position for physics
    let brushX = brushStartX;
    let brushY = brushStartY;

    // Determine puddle BASE color:
    // - Puddle stays mostly oldColor during mixing
    // - Drop color is shown as overlay effect (separate gradient)
    // - Only at end does it smoothly transition to target
    // - Water animations also transition color (dilute/concentrate)
    let currentPuddleColor = displayedColor;

    // Paint mixing animation
    if (anim.phase === 'mix') {
      // Keep old color for first 70%, then gently transition to target
      const mixProgress = anim.progress;
      if (mixProgress < 0.7) {
        currentPuddleColor = anim.oldColor;
      } else {
        // Smooth transition in last 30%
        const toTarget = (mixProgress - 0.7) / 0.3;
        currentPuddleColor = lerpHexColor(anim.oldColor, anim.targetColor, easeInOutCubic(toTarget));
      }
    } else if (anim.phase === 'brushExit') {
      // Continue smooth transition to target
      const exitProgress = easeInOutCubic(anim.progress);
      currentPuddleColor = lerpHexColor(anim.oldColor, anim.targetColor, 0.5 + exitProgress * 0.5);
    } else if (anim.phase !== 'idle') {
      // During drop/splash/brushEnter - keep old color
      currentPuddleColor = anim.oldColor;
    }

    // Water animation - color dilutes (lighter) or concentrates (darker)
    if (waterAnim.phase === 'waterDrop') {
      // Color transitions to diluted target during water drop
      const p = waterAnim.progress;
      // Start transitioning after splash lands (p > 0.5)
      if (p > 0.5) {
        const colorProgress = (p - 0.5) / 0.5;
        currentPuddleColor = lerpHexColor(waterAnim.oldColor, waterAnim.targetColor, easeInOutCubic(colorProgress));
      } else {
        currentPuddleColor = waterAnim.oldColor;
      }
    } else if (waterAnim.phase === 'drying') {
      // Color transitions to concentrated target during drying
      const p = waterAnim.progress;
      currentPuddleColor = lerpHexColor(waterAnim.oldColor, waterAnim.targetColor, easeInOutCubic(p));
    }

    // Stable seed - shape only changes when MIXING (brush moves it)
    // Water changes should NOT affect blob shape
    const isAnimating = anim.phase !== 'idle';
    const baseSeed = isAnimating ? `blob-${anim.oldColor}` : `blob-${displayedColor}`;
    const seed = baseSeed; // Don't include waterAmount - shape stays stable
    const rng = seededRandom(hashString(seed));

    const rgb = hexToRgb(currentPuddleColor);
    const darkerHex = rgbToHex(
      Math.max(0, rgb[0] - 30),
      Math.max(0, rgb[1] - 30),
      Math.max(0, rgb[2] - 30)
    );
    const lighterHex = rgbToHex(
      Math.min(255, rgb[0] + 20),
      Math.min(255, rgb[1] + 20),
      Math.min(255, rgb[2] + 20)
    );

    // ═══ Ceramic Palette Well (matching PigmentChip style) ═══
    const wellR = 7; // corner radius
    const wellMarginX = 3;
    const wellMarginTop = 2;
    const wellMarginBottom = 1;
    const wellW = canvasWidth - wellMarginX * 2;
    const wellH = canvasHeight - wellMarginTop - wellMarginBottom;

    // Outer shadow for depth
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.12)';
    ctx.shadowBlur = 4;
    ctx.shadowOffsetY = 2;
    ctx.beginPath();
    ctx.roundRect(wellMarginX, wellMarginTop, wellW, wellH, wellR);
    ctx.fillStyle = '#f5f3f0';
    ctx.fill();
    ctx.restore();

    // Inner gradient for concave effect
    const wellGrad = ctx.createLinearGradient(0, 0, 0, canvasHeight);
    wellGrad.addColorStop(0, '#e8e5e0');
    wellGrad.addColorStop(0.3, '#f8f6f3');
    wellGrad.addColorStop(0.7, '#faf9f7');
    wellGrad.addColorStop(1, '#f0ede8');
    ctx.fillStyle = wellGrad;
    ctx.beginPath();
    ctx.roundRect(wellMarginX + 1, wellMarginTop + 1, wellW - 2, wellH - 2, wellR - 0.5);
    ctx.fill();

    // Subtle rim highlight
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(wellMarginX + 2, wellMarginTop + 1.5, wellW - 4, wellH - 4, wellR - 1);
    ctx.stroke();

    // ═══ Calculate brush position for physics ═══
    if (anim.phase === 'brushEnter') {
      const p = easeOutCubic(anim.progress);
      brushX = brushStartX + (brushMixX - brushStartX) * p;
      brushY = brushStartY + (brushMixY - brushStartY) * p;
    } else if (anim.phase === 'mix') {
      const p = anim.progress;
      const t = p * Math.PI * 2;
      brushX = puddleCx + Math.sin(t) * puddleR * 0.25;
      brushY = puddleCy + Math.sin(t * 2) * puddleR * 0.2;
    } else if (anim.phase === 'brushExit') {
      const p = easeInCubic(anim.progress);
      brushX = brushMixX + (brushStartX - brushMixX) * p;
      brushY = brushMixY + (brushStartY - brushMixY) * p;
    }

    // ═══ Paint Puddle (smooth circular with subtle organic edges) ═══
    const points: { x: number; y: number }[] = [];
    const segments = 48; // More segments for smoother circle

    for (let i = 0; i < segments; i++) {
      const t = i / segments;
      const angle = t * Math.PI * 2;

      // Circular base
      const rx = Math.cos(angle);
      const ry = Math.sin(angle);

      // Organic variation depends on water amount
      // High water = smoother, rounder (surface tension)
      // Low water = irregular, dried edges
      const baseNoise = waterAmount > 0.5
        ? 0.97 + rng() * 0.06   // Wet: very smooth
        : 0.92 + rng() * 0.16;  // Dry: more irregular
      const noise = baseNoise;

      // Physics: push away from brush during mixing
      let pushX = 0, pushY = 0;
      if (anim.phase === 'mix' || anim.phase === 'brushEnter') {
        const ptX = puddleCx + rx * puddleR * 0.85;
        const ptY = puddleCy + ry * puddleR * 0.85;
        const dx = ptX - brushX;
        const dy = ptY - brushY;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const pushStrength = Math.max(0, 1 - dist / (puddleR * 0.5)) * 8;
        if (dist > 0) {
          pushX = (dx / dist) * pushStrength;
          pushY = (dy / dist) * pushStrength;
        }
      }

      points.push({
        x: puddleCx + rx * puddleR * 0.85 * noise + pushX,
        y: puddleCy + ry * puddleR * 0.85 * noise + pushY,
      });
    }

    // ═══ WATERCOLOR PAINT WITH TEXTURE ═══

    // Get all active tone colors for gradient display
    const allToneColors = toneToAllGradientColors(tone);

    // 1. Soft outer bloom (water spreading)
    // More water = stronger bloom (dilution)
    const bloomAlpha = waterAmount > 0.5 ? 0.15 + (waterAmount - 0.5) * 0.2 : 0.15;
    const bloomGrad = ctx.createRadialGradient(
      puddleCx, puddleCy, puddleR * 0.2,
      puddleCx, puddleCy, puddleR * 1.1
    );
    bloomGrad.addColorStop(0, withAlpha(currentPuddleColor, bloomAlpha));
    bloomGrad.addColorStop(0.5, withAlpha(currentPuddleColor, bloomAlpha * 0.4));
    bloomGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = bloomGrad;
    ctx.beginPath();
    drawSmoothBlob(ctx, points, puddleCx, puddleCy, 1.15);
    ctx.fill();

    // 2. Main paint body - like paint drops spreading in water puddle
    ctx.save();
    ctx.beginPath();
    drawSmoothBlob(ctx, points, puddleCx, puddleCy, 1.0);
    ctx.clip();

    // Water dilution factor: more water = more transparent (diluted)
    const dilutionFactor = waterAmount > 0.5 ? 0.7 + (1 - waterAmount) * 0.6 : 1.0;
    const concentrationBoost = waterAmount < 0.5 ? 1.0 + (0.5 - waterAmount) * 0.4 : 1.0;

    if (allToneColors.length >= 1) {
      // Paper base
      ctx.fillStyle = 'rgba(248, 246, 242, 0.3)';
      ctx.fillRect(puddleCx - puddleR, puddleCy - puddleR, puddleR * 2, puddleR * 2);

      if (allToneColors.length === 1) {
        // Single color - centered paint drop in water puddle
        const color = allToneColors[0];
        const dropX = puddleCx;
        const dropY = puddleCy;
        const spreadRadius = puddleR * 0.75;

        const dropGrad = ctx.createRadialGradient(
          dropX, dropY, 0,
          dropX, dropY, spreadRadius
        );

        // Clear at center, fading to transparent at edges - like paint drop in water
        const centerAlpha = 0.65;
        dropGrad.addColorStop(0, withAlpha(color.hex, centerAlpha * dilutionFactor * concentrationBoost));
        dropGrad.addColorStop(0.3, withAlpha(color.hex, centerAlpha * 0.7 * dilutionFactor * concentrationBoost));
        dropGrad.addColorStop(0.6, withAlpha(color.hex, centerAlpha * 0.35 * dilutionFactor * concentrationBoost));
        dropGrad.addColorStop(1, 'transparent');

        ctx.fillStyle = dropGrad;
        ctx.fillRect(puddleCx - puddleR, puddleCy - puddleR, puddleR * 2, puddleR * 2);
      } else {
        // Multiple colors - paint drops in reverse order - weakest first, strongest on top
        // This way stronger colors are more visible (painted last = on top)
        for (let i = allToneColors.length - 1; i >= 0; i--) {
          const color = allToneColors[i];
          // Use original index for positioning (so colors don't swap positions)
          const positionIndex = allToneColors.length - 1 - i;
          const angle = (positionIndex / allToneColors.length) * Math.PI * 2 + rng() * 0.2;

          // Drop position - based on weight (stronger = closer to center)
          const distFromCenter = puddleR * (0.35 - color.weight * 0.2);
          const dropX = puddleCx + Math.cos(angle) * distFromCenter;
          const dropY = puddleCy + Math.sin(angle) * distFromCenter;

          // Drop spreads based on weight (stronger = spreads more)
          const spreadRadius = puddleR * (0.5 + color.weight * 0.4);

          // Create radial gradient from drop point
          const dropGrad = ctx.createRadialGradient(
            dropX, dropY, 0,
            dropX, dropY, spreadRadius
          );

          // Soft watercolor bleeding - transparent at edges
          // Dramatically scale opacity with weight - weak colors nearly invisible
          // This matches the dialogue overlay which only shows top 2 colors
          const weightSquared = color.weight * color.weight; // Exponential scaling
          const baseAlpha = 0.25 + weightSquared * 0.55;
          const centerAlpha = baseAlpha * dilutionFactor * concentrationBoost;
          dropGrad.addColorStop(0, withAlpha(color.hex, centerAlpha));
          dropGrad.addColorStop(0.3, withAlpha(color.hex, centerAlpha * 0.75));
          dropGrad.addColorStop(0.6, withAlpha(color.hex, centerAlpha * 0.35));
          dropGrad.addColorStop(1, 'transparent');

          ctx.fillStyle = dropGrad;
          ctx.fillRect(puddleCx - puddleR, puddleCy - puddleR, puddleR * 2, puddleR * 2);
        }
      }
    } else {
      // No colors - fallback to traditional gradient
      const baseGrad = ctx.createRadialGradient(
        puddleCx - puddleR * 0.15, puddleCy - puddleR * 0.15, 0,
        puddleCx, puddleCy, puddleR * 0.9
      );
      baseGrad.addColorStop(0, withAlpha(lighterHex, 0.6 * dilutionFactor * concentrationBoost));
      baseGrad.addColorStop(0.3, withAlpha(currentPuddleColor, 0.7 * dilutionFactor * concentrationBoost));
      baseGrad.addColorStop(0.7, withAlpha(currentPuddleColor, 0.6 * dilutionFactor * concentrationBoost));
      baseGrad.addColorStop(1, withAlpha(darkerHex, 0.45 * dilutionFactor * concentrationBoost));

      ctx.fillStyle = baseGrad;
      ctx.fillRect(puddleCx - puddleR, puddleCy - puddleR, puddleR * 2, puddleR * 2);
    }

    ctx.restore();

    // 3. Delicate watercolor texture overlay
    ctx.save();
    ctx.beginPath();
    drawSmoothBlob(ctx, points, puddleCx, puddleCy, 1.0);
    ctx.clip();

    // Very fine paper texture - barely visible
    ctx.globalAlpha = 0.03;
    for (let i = 0; i < 80; i++) {
      const gx = puddleCx - puddleR * 0.5 + rng() * puddleR;
      const gy = puddleCy - puddleR * 0.5 + rng() * puddleR;
      const gs = 0.3 + rng() * 0.8; // Smaller particles
      ctx.fillStyle = rng() > 0.6 ? 'rgba(255,255,255,0.4)' : 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.arc(gx, gy, gs, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle pigment granulation - very delicate
    ctx.globalAlpha = 0.05;
    for (let i = 0; i < 30; i++) {
      const px = puddleCx - puddleR * 0.35 + rng() * puddleR * 0.7;
      const py = puddleCy - puddleR * 0.35 + rng() * puddleR * 0.7;
      const ps = 0.8 + rng() * 1.5; // Smaller, finer particles
      ctx.fillStyle = darkerHex;
      ctx.beginPath();
      ctx.arc(px, py, ps, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft color variation - gentle blooms
    ctx.globalAlpha = 0.08;
    for (let i = 0; i < 3; i++) {
      const patchX = puddleCx - puddleR * 0.25 + rng() * puddleR * 0.5;
      const patchY = puddleCy - puddleR * 0.2 + rng() * puddleR * 0.4;
      const patchR = puddleR * (0.12 + rng() * 0.18);
      const patchGrad = ctx.createRadialGradient(patchX, patchY, 0, patchX, patchY, patchR);
      const patchColor = rng() > 0.5 ? lighterHex : darkerHex;
      patchGrad.addColorStop(0, withAlpha(patchColor, 0.2));
      patchGrad.addColorStop(0.5, withAlpha(patchColor, 0.08));
      patchGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = patchGrad;
      ctx.beginPath();
      ctx.arc(patchX, patchY, patchR, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // 6. Delicate wet edge - subtle pigment concentration
    // Low water = stronger edge (dried pigment concentration)
    // But cap the maximum to avoid overly dark edges
    const edgeStrength = waterAmount < 0.5
      ? Math.min(0.38, 0.25 + (0.5 - waterAmount) * 0.26)
      : 0.25;
    const edgeWidth = waterAmount < 0.5
      ? Math.min(2.2, 1.8 + (0.5 - waterAmount) * 0.8)
      : 1.8;
    ctx.strokeStyle = withAlpha(darkerHex, edgeStrength);
    ctx.lineWidth = edgeWidth;
    ctx.beginPath();
    drawSmoothBlob(ctx, points, puddleCx, puddleCy, 1.0);
    ctx.stroke();

    // Very soft outer bloom (less visible when dry)
    ctx.strokeStyle = withAlpha(darkerHex, 0.08 * Math.min(1, waterAmount * 2));
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    drawSmoothBlob(ctx, points, puddleCx, puddleCy, 1.03);
    ctx.stroke();

    // 7. Soft highlight (wet paint reflection)
    // More water = stronger reflection, less water = duller surface
    const wetness = Math.max(0, Math.min(1, waterAmount * 1.5)); // Scale up water effect
    const highlightAlpha = wetness * 0.3; // Fades as it dries
    const brightSpotAlpha = wetness * 0.5;

    if (wetness > 0.1) { // Only show highlights when wet enough
      ctx.fillStyle = `rgba(255,255,255,${highlightAlpha})`;
      ctx.beginPath();
      ctx.ellipse(
        puddleCx - puddleR * 0.18, puddleCy - puddleR * 0.18,
        puddleR * 0.15, puddleR * 0.08,
        -Math.PI / 5, 0, Math.PI * 2
      );
      ctx.fill();

      // Tiny bright spot
      ctx.fillStyle = `rgba(255,255,255,${brightSpotAlpha})`;
      ctx.beginPath();
      ctx.arc(puddleCx - puddleR * 0.2, puddleCy - puddleR * 0.2, puddleR * 0.03, 0, Math.PI * 2);
      ctx.fill();
    }

    // ═══ Falling Drop ═══
    if (anim.phase === 'drop') {
      const p = anim.progress;
      const dropStartY = 0;
      const dropEndY = puddleCy - puddleR * 0.15;
      const dropY = dropStartY + (dropEndY - dropStartY) * easeInQuad(p);
      const dropX = puddleCx;

      // Shadow
      ctx.globalAlpha = 0.12 * p;
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(puddleCx, puddleCy, 5 + p * 3, 2 + p * 1.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      // Teardrop
      const dropSize = 7;
      const stretch = 1 + p * 0.6;

      ctx.fillStyle = anim.dropColor;
      ctx.beginPath();
      ctx.moveTo(dropX, dropY - dropSize * stretch);
      ctx.quadraticCurveTo(dropX + dropSize * 0.85, dropY - dropSize * 0.2, dropX, dropY + dropSize * 0.6);
      ctx.quadraticCurveTo(dropX - dropSize * 0.85, dropY - dropSize * 0.2, dropX, dropY - dropSize * stretch);
      ctx.fill();

      // Highlight
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.arc(dropX - 2, dropY - dropSize * 0.2, 2, 0, Math.PI * 2);
      ctx.fill();
    }

    // ═══ Splash + Drop spot lands ═══
    if (anim.phase === 'splash') {
      const p = anim.progress;
      const alpha = 0.7 * (1 - p);

      // Ripples
      for (let i = 0; i < 3; i++) {
        const rippleR = puddleR * (0.2 + p * 0.5 + i * 0.1);
        ctx.globalAlpha = alpha * (1 - i * 0.25);
        ctx.strokeStyle = anim.dropColor;
        ctx.lineWidth = 2.5 - p * 1.5;
        ctx.beginPath();
        ctx.arc(puddleCx, puddleCy, rippleR, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Splashing droplets
      ctx.globalAlpha = alpha * 0.7;
      for (let i = 0; i < 5; i++) {
        const angle = (i / 5) * Math.PI * 2 - Math.PI / 2;
        const dist = puddleR * (0.3 + p * 0.4);
        const dx = puddleCx + Math.cos(angle) * dist;
        const dy = puddleCy + Math.sin(angle) * dist * 0.5 - (1 - p) * 8;
        ctx.fillStyle = anim.dropColor;
        ctx.beginPath();
        ctx.arc(dx, dy, 2 * (1 - p * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }

      // DROP SPOT: lands and stays in center
      const dropSpotGrad = ctx.createRadialGradient(
        puddleCx, puddleCy, 0,
        puddleCx, puddleCy, puddleR * 0.25
      );
      dropSpotGrad.addColorStop(0, withAlpha(anim.dropColor, 0.6));
      dropSpotGrad.addColorStop(0.5, withAlpha(anim.dropColor, 0.4));
      dropSpotGrad.addColorStop(1, withAlpha(anim.dropColor, 0.1));
      ctx.globalAlpha = 1;
      ctx.fillStyle = dropSpotGrad;
      ctx.beginPath();
      ctx.arc(puddleCx, puddleCy, puddleR * 0.25, 0, Math.PI * 2);
      ctx.fill();

      ctx.globalAlpha = 1;
    }

    // ═══ Brush entering: drop spot stays visible ═══
    if (anim.phase === 'brushEnter') {
      // Drop spot persists, concentrated
      const dropSpotGrad = ctx.createRadialGradient(
        puddleCx, puddleCy, 0,
        puddleCx, puddleCy, puddleR * 0.25
      );
      dropSpotGrad.addColorStop(0, withAlpha(anim.dropColor, 0.55));
      dropSpotGrad.addColorStop(0.4, withAlpha(anim.dropColor, 0.4));
      dropSpotGrad.addColorStop(0.8, withAlpha(anim.dropColor, 0.15));
      dropSpotGrad.addColorStop(1, 'transparent');
      ctx.fillStyle = dropSpotGrad;
      ctx.beginPath();
      ctx.arc(puddleCx, puddleCy, puddleR * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // ═══ Watercolor mixing: drop stays in center, brush spreads it ═══
    if (anim.phase === 'mix') {
      const p = anim.progress;

      // --- Central drop spot: stays concentrated, then brush spreads it ---

      // Drop stays compact longer, then spreads in the latter half
      const spreadStart = 0.3; // Only start spreading after 30%
      const spreadProgress = Math.max(0, (p - spreadStart) / (1 - spreadStart));

      // Drop radius: stays small, then expands
      const dropSpreadRadius = puddleR * (0.2 + spreadProgress * 0.55);

      // Concentration: stays strong, then gradually dilutes
      // More prominent at start (0.65), ending lighter (0.15)
      const dropConcentration = 0.65 * (1 - spreadProgress * 0.75);

      // Central concentrated drop
      const dropGrad = ctx.createRadialGradient(
        puddleCx, puddleCy, 0,
        puddleCx, puddleCy, dropSpreadRadius
      );

      // Drop color stays prominent, gradually diluting
      dropGrad.addColorStop(0, withAlpha(anim.dropColor, dropConcentration));
      dropGrad.addColorStop(0.25, withAlpha(anim.dropColor, dropConcentration * 0.8));
      dropGrad.addColorStop(0.5, withAlpha(anim.dropColor, dropConcentration * 0.4));
      dropGrad.addColorStop(0.8, withAlpha(anim.dropColor, dropConcentration * 0.15));
      dropGrad.addColorStop(1, 'transparent');

      ctx.fillStyle = dropGrad;
      ctx.beginPath();
      ctx.arc(puddleCx, puddleCy, dropSpreadRadius, 0, Math.PI * 2);
      ctx.fill();

      // --- Soft edge where spreading color meets puddle ---
      if (p > 0.4) {
        const blendProgress = (p - 0.4) / 0.6;
        const edgeGrad = ctx.createRadialGradient(
          puddleCx, puddleCy, dropSpreadRadius * 0.8,
          puddleCx, puddleCy, puddleR
        );
        const blendColor = lerpHexColor(anim.dropColor, anim.targetColor, blendProgress);
        edgeGrad.addColorStop(0, withAlpha(blendColor, 0.1 * (1 - blendProgress)));
        edgeGrad.addColorStop(0.5, withAlpha(blendColor, 0.05 * (1 - blendProgress)));
        edgeGrad.addColorStop(1, 'transparent');

        ctx.globalAlpha = 1;
        ctx.fillStyle = edgeGrad;
        ctx.beginPath();
        ctx.arc(puddleCx, puddleCy, puddleR, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
    }

    // ═══ Brush (only visible during brushEnter, mix, brushExit) ═══
    const showBrush = ['brushEnter', 'mix', 'brushExit'].includes(anim.phase);

    if (showBrush) {
      // brushX, brushY already calculated above for physics
      let brushAngle = -Math.PI / 4;
      let brushOpacity = 1;
      let brushHasPaint = false;
      let brushPaintColor = anim.dropColor;

      if (anim.phase === 'brushEnter') {
        brushAngle = -Math.PI / 4 + (Math.PI / 6) * easeOutCubic(anim.progress);
        brushOpacity = Math.min(1, anim.progress * 2);
      } else if (anim.phase === 'mix') {
        const p = anim.progress;
        const t = p * Math.PI * 2;

        // Gentle tilting motion
        brushAngle = -Math.PI / 8 + Math.sin(t * 1.5) * 0.12;
        brushHasPaint = true;

        // Brush picks up blended color gradually
        if (p < 0.5) {
          brushPaintColor = lerpHexColor(anim.dropColor, anim.oldColor, p * 0.6);
        } else {
          brushPaintColor = lerpHexColor(
            lerpHexColor(anim.dropColor, anim.oldColor, 0.3),
            anim.targetColor,
            (p - 0.5) * 2
          );
        }
      } else if (anim.phase === 'brushExit') {
        // brushX, brushY already calculated above
        const p = anim.progress;
        brushAngle = -Math.PI / 6 + (-Math.PI / 4 + Math.PI / 6) * easeInCubic(p);
        brushOpacity = 1 - p;
        brushHasPaint = p < 0.5;
        brushPaintColor = anim.targetColor;
      }

      ctx.globalAlpha = brushOpacity;
      drawBrush(ctx, brushX, brushY, brushAngle, brushPaintColor, brushHasPaint);
      ctx.globalAlpha = 1;
    }

    // ═══ Water Animation Effects ═══
    if (waterAnim.phase === 'waterDrop') {
      const p = waterAnim.progress;
      const dropCount = waterAnim.dropCount;

      // Each drop has its own timing window
      const dropDuration = 1 / dropCount;

      for (let dropIndex = 0; dropIndex < dropCount; dropIndex++) {
        const dropStart = dropIndex * dropDuration * 0.7; // Overlap drops slightly
        const dropEnd = dropStart + dropDuration;
        const dropProgress = Math.max(0, Math.min(1, (p - dropStart) / (dropEnd - dropStart)));

        if (dropProgress <= 0 || dropProgress > 1.2) continue;

        // Each drop has slightly different position
        const xOffset = (dropIndex - (dropCount - 1) / 2) * 8;
        const dropStartY = -5 - dropIndex * 10;
        const dropEndY = puddleCy;
        const dropY = dropStartY + (dropEndY - dropStartY) * easeInQuad(Math.min(1, dropProgress * 1.3));
        const dropX = puddleCx + puddleR * 0.2 + xOffset;

        if (dropProgress < 0.75) {
          // Falling drop
          const dropAlpha = dropProgress < 0.65 ? 1 : 1 - (dropProgress - 0.65) / 0.1;
          ctx.globalAlpha = dropAlpha * 0.9;

          const dropSize = 10;
          const stretch = 1 + Math.min(dropProgress, 0.5) * 1.2;

          // Drop shadow
          ctx.fillStyle = 'rgba(0,0,0,0.08)';
          ctx.beginPath();
          ctx.ellipse(puddleCx + xOffset * 0.5, puddleCy + 5, dropSize * 0.6, dropSize * 0.2, 0, 0, Math.PI * 2);
          ctx.fill();

          // Main drop
          const waterGrad = ctx.createRadialGradient(dropX - 2, dropY - 3, 0, dropX, dropY, dropSize);
          waterGrad.addColorStop(0, 'rgba(220, 240, 255, 0.95)');
          waterGrad.addColorStop(0.4, 'rgba(150, 210, 250, 0.85)');
          waterGrad.addColorStop(0.8, 'rgba(100, 180, 230, 0.7)');
          waterGrad.addColorStop(1, 'rgba(80, 160, 220, 0.5)');

          ctx.fillStyle = waterGrad;
          ctx.beginPath();
          ctx.moveTo(dropX, dropY - dropSize * stretch);
          ctx.quadraticCurveTo(dropX + dropSize * 0.7, dropY, dropX, dropY + dropSize * 0.5);
          ctx.quadraticCurveTo(dropX - dropSize * 0.7, dropY, dropX, dropY - dropSize * stretch);
          ctx.fill();

          // Highlight
          ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
          ctx.beginPath();
          ctx.ellipse(dropX - 2, dropY - dropSize * 0.4, 2.5, 1.5, -0.3, 0, Math.PI * 2);
          ctx.fill();
        }

        // Splash ripples when this drop lands
        if (dropProgress > 0.6) {
          const splashP = (dropProgress - 0.6) / 0.4;
          const splashX = puddleCx + xOffset * 0.3;

          // Small ripple for each drop
          ctx.globalAlpha = 0.5 * (1 - splashP);
          ctx.strokeStyle = 'rgba(150, 210, 250, 0.6)';
          ctx.lineWidth = 2 * (1 - splashP);

          for (let i = 0; i < 2; i++) {
            const rippleR = puddleR * (0.1 + splashP * 0.25 + i * 0.08);
            ctx.beginPath();
            ctx.arc(splashX, puddleCy, rippleR, 0, Math.PI * 2);
            ctx.stroke();
          }
        }
      }

      // Overall water spreading effect near the end
      if (p > 0.7) {
        const spreadP = (p - 0.7) / 0.3;
        ctx.globalAlpha = 0.4 * (1 - spreadP);
        const spreadGrad = ctx.createRadialGradient(puddleCx, puddleCy, 0, puddleCx, puddleCy, puddleR * 0.6);
        spreadGrad.addColorStop(0, 'rgba(150, 210, 250, 0.3)');
        spreadGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = spreadGrad;
        ctx.beginPath();
        ctx.arc(puddleCx, puddleCy, puddleR * (0.4 + spreadP * 0.3), 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
    }

    if (waterAnim.phase === 'drying') {
      const p = waterAnim.progress;

      // Multiple rising steam/vapor wisps - stronger effect
      for (let i = 0; i < 6; i++) {
        const baseX = puddleCx - puddleR * 0.4 + (i / 5) * puddleR * 0.8;
        const wispY = puddleCy - puddleR * 0.2 - p * 40 - i * 8;
        const wispSize = 8 + Math.sin(p * Math.PI + i) * 4;
        const waveX = Math.sin(p * Math.PI * 3 + i * 1.5) * 8;

        ctx.globalAlpha = 0.5 * (1 - p * 0.7) * (1 - i * 0.1);

        // Vapor wisp
        const vaporGrad = ctx.createRadialGradient(baseX + waveX, wispY, 0, baseX + waveX, wispY, wispSize);
        vaporGrad.addColorStop(0, 'rgba(200, 225, 250, 0.6)');
        vaporGrad.addColorStop(0.5, 'rgba(180, 210, 240, 0.3)');
        vaporGrad.addColorStop(1, 'transparent');

        ctx.fillStyle = vaporGrad;
        ctx.beginPath();
        ctx.arc(baseX + waveX, wispY, wispSize, 0, Math.PI * 2);
        ctx.fill();
      }

      // Wavy rising lines
      ctx.globalAlpha = 0.3 * (1 - p);
      ctx.strokeStyle = 'rgba(180, 210, 240, 0.5)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const startX = puddleCx - puddleR * 0.25 + i * puddleR * 0.25;
        ctx.beginPath();
        ctx.moveTo(startX, puddleCy - puddleR * 0.2);
        ctx.quadraticCurveTo(
          startX + Math.sin(p * Math.PI * 2 + i) * 10,
          puddleCy - puddleR * 0.4 - p * 20,
          startX + Math.sin(p * Math.PI * 3 + i) * 8,
          puddleCy - puddleR * 0.6 - p * 35
        );
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
    }

  }, [displayedColor, size, waterAmount, canvasWidth, canvasHeight, anim, waterAnim]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        width: canvasWidth,
        height: canvasHeight,
        display: 'block',
        flexShrink: 0,
      }}
    />
  );
};

function drawBrush(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  paintColor: string,
  hasPaint: boolean
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // MUCH BIGGER brush for larger canvas
  const tipLength = 38;
  const tipWidth = 16;

  // Bristle shape
  ctx.beginPath();
  ctx.moveTo(0, -tipWidth / 2);
  ctx.quadraticCurveTo(tipLength * 0.7, -tipWidth / 2.3, tipLength, 0);
  ctx.quadraticCurveTo(tipLength * 0.7, tipWidth / 2.3, 0, tipWidth / 2);
  ctx.closePath();

  // Bristle gradient
  const bristleGrad = ctx.createLinearGradient(0, 0, tipLength, 0);
  bristleGrad.addColorStop(0, '#B89B6A');
  bristleGrad.addColorStop(0.25, '#D4B896');
  bristleGrad.addColorStop(0.6, '#E8D4B8');
  bristleGrad.addColorStop(1, '#F2E8DC');
  ctx.fillStyle = bristleGrad;
  ctx.fill();

  // Bristle strands
  ctx.strokeStyle = 'rgba(120, 95, 60, 0.2)';
  ctx.lineWidth = 0.5;
  for (let i = 0; i < 12; i++) {
    const yOff = (i / 11 - 0.5) * tipWidth * 0.8;
    const wave = Math.sin(i * 0.8) * 0.3;
    ctx.beginPath();
    ctx.moveTo(2, yOff);
    ctx.quadraticCurveTo(tipLength * 0.5 + wave, yOff * 0.55, tipLength - 1, yOff * 0.15);
    ctx.stroke();
  }

  // Paint on tip
  if (hasPaint) {
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.moveTo(tipLength * 0.4, -tipWidth / 3);
    ctx.quadraticCurveTo(tipLength * 0.75, -tipWidth / 4.5, tipLength, 0);
    ctx.quadraticCurveTo(tipLength * 0.75, tipWidth / 4.5, tipLength * 0.4, tipWidth / 3);
    ctx.closePath();
    ctx.fillStyle = paintColor;
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Ferrule (scaled for much bigger brush)
  ctx.fillStyle = '#A8A8A8';
  ctx.beginPath();
  ctx.rect(-16, -tipWidth / 2 - 2, 18, tipWidth + 4);
  ctx.fill();

  // Ferrule details
  ctx.fillStyle = 'rgba(255,255,255,0.4)';
  ctx.fillRect(-14, -tipWidth / 2, 4, tipWidth);
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.fillRect(0, -tipWidth / 2 - 2, 3, tipWidth + 4);

  // Handle (much longer)
  const handleGrad = ctx.createLinearGradient(-16, 0, -50, 0);
  handleGrad.addColorStop(0, '#5D4E37');
  handleGrad.addColorStop(0.4, '#8B7355');
  handleGrad.addColorStop(1, '#6B5B45');
  ctx.fillStyle = handleGrad;
  ctx.beginPath();
  ctx.roundRect(-50, -tipWidth / 2 + 2, 36, tipWidth - 4, 4);
  ctx.fill();

  ctx.restore();
}

function drawSmoothBlob(
  ctx: CanvasRenderingContext2D,
  points: { x: number; y: number }[],
  cx: number,
  cy: number,
  scale: number
) {
  if (points.length < 3) return;
  const scaled = points.map(p => ({
    x: cx + (p.x - cx) * scale,
    y: cy + (p.y - cy) * scale,
  }));
  ctx.moveTo((scaled[0].x + scaled[1].x) / 2, (scaled[0].y + scaled[1].y) / 2);
  for (let i = 1; i <= scaled.length; i++) {
    const curr = scaled[i % scaled.length];
    const next = scaled[(i + 1) % scaled.length];
    ctx.quadraticCurveTo(curr.x, curr.y, (curr.x + next.x) / 2, (curr.y + next.y) / 2);
  }
  ctx.closePath();
}

function hexToRgb(hex: string): [number, number, number] {
  const r = parseInt(hex.slice(1, 3), 16) || 128;
  const g = parseInt(hex.slice(3, 5), 16) || 128;
  const b = parseInt(hex.slice(5, 7), 16) || 128;
  return [r, g, b];
}

function rgbToHex(r: number, g: number, b: number): string {
  return '#' + [r, g, b].map(x => Math.round(x).toString(16).padStart(2, '0')).join('');
}

function easeInQuad(t: number): number {
  return t * t;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInCubic(t: number): number {
  return t * t * t;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}
