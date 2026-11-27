"use client";

import Image from "next/image";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  motion,
  useScroll,
  useTransform,
  useMotionValue,
} from "framer-motion";
import { HeadLayers } from "@/components/head-layers";

function subscribeToMotionPreference(onStoreChange: () => void) {
  const query = window.matchMedia("(prefers-reduced-motion: reduce)");
  query.addEventListener("change", onStoreChange);
  return () => query.removeEventListener("change", onStoreChange);
}

function readMotionPreference() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function useReducedMotionPreference() {
  return useSyncExternalStore(
    subscribeToMotionPreference,
    readMotionPreference,
    () => false,
  );
}

export function StudioStoryMedia() {
  const stageRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotionPreference();
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start start", "end start"],
  });
  const portraitY = useTransform(scrollYProgress, [0, 1], [0, -54]);
  const portraitX = useTransform(scrollYProgress, [0, 1], [0, -42]);
  const portraitOpacity = useTransform(scrollYProgress, [0, 1], [1, 0.62]);
  const lidRotation = useTransform(scrollYProgress, [0, 0.8], [0, -13]);
  const staticLidRotation = useMotionValue(0);
  const proofY = useTransform(scrollYProgress, [0, 1], [42, -18]);
  const proofScale = useTransform(scrollYProgress, [0, 1], [0.94, 1]);

  return (
    <figure ref={stageRef} className="story-stage" aria-labelledby="story-caption">
      <motion.div
        className="story-proof"
        style={reduceMotion ? undefined : { y: proofY, scale: proofScale }}
      >
        <div className="story-proof-web">
          <div className="browser-bar" aria-hidden="true">
            <span />
            <span />
            <span />
            <small>WEB / PROJECT OVERVIEW</small>
          </div>
          <Image
            src="/proof/upscale-web.png"
            alt="UpScale.Build web project overview using fictional demonstration data"
            width={1600}
            height={900}
            sizes="(max-width: 900px) 88vw, 45vw"
          />
        </div>
        <div className="story-device story-device-tablet" aria-hidden="true">
          <span>iPad</span>
          <Image
            src="/proof/upscale-ipad.png"
            alt=""
            width={2752}
            height={2064}
            sizes="(max-width: 900px) 38vw, 17vw"
          />
        </div>
        <div className="story-device story-device-phone" aria-hidden="true">
          <span>iPhone</span>
          <Image
            src="/proof/upscale-iphone.png"
            alt=""
            width={1284}
            height={2778}
            sizes="(max-width: 900px) 22vw, 9vw"
          />
        </div>
      </motion.div>

      <motion.div
        className="story-portrait"
        style={
          reduceMotion
            ? undefined
            : { x: portraitX, y: portraitY, opacity: portraitOpacity }
        }
      >
        <HeadLayers lidRotation={reduceMotion ? staticLidRotation : lidRotation} />
      </motion.div>

      <figcaption id="story-caption" className="story-caption">
        <strong>UpScale.Build</strong>
        <span>Interfaces use fictional demonstration data.</span>
      </figcaption>
    </figure>
  );
}

type NetworkInformationLike = {
  saveData?: boolean;
};

function prefersReducedData() {
  return Boolean(
    (navigator as Navigator & { connection?: NetworkInformationLike }).connection
      ?.saveData,
  );
}

export function HeroReel() {
  const heroRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const isVisibleRef = useRef(true);
  const [canPlayMotion, setCanPlayMotion] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [userPaused, setUserPaused] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePlaybackEligibility = () => {
      setCanPlayMotion(!query.matches && !prefersReducedData());
    };

    updatePlaybackEligibility();
    query.addEventListener("change", updatePlaybackEligibility);
    return () => query.removeEventListener("change", updatePlaybackEligibility);
  }, []);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!canPlayMotion) {
      video.pause();
      video.load();
      return;
    }

    if (userPaused) return;

    void video.play().catch(() => setIsPlaying(false));
  }, [canPlayMotion, userPaused]);

  useEffect(() => {
    if (!canPlayMotion) return;

    const hero = heroRef.current;
    const video = videoRef.current;
    if (!hero || !video) return;

    const pauseWhenHidden = () => {
      if (document.hidden) {
        video.pause();
        return;
      }

      if (isVisibleRef.current && !userPaused) {
        void video.play().catch(() => setIsPlaying(false));
      }
    };

    document.addEventListener("visibilitychange", pauseWhenHidden);

    if (!("IntersectionObserver" in window)) {
      return () => document.removeEventListener("visibilitychange", pauseWhenHidden);
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        isVisibleRef.current = entry.isIntersecting;
        if (!entry.isIntersecting) {
          video.pause();
        } else if (!userPaused && !document.hidden) {
          void video.play().catch(() => setIsPlaying(false));
        }
      },
      { threshold: 0.1 },
    );

    observer.observe(hero);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", pauseWhenHidden);
    };
  }, [canPlayMotion, userPaused]);

  function togglePlayback() {
    const video = videoRef.current;
    if (!video || !canPlayMotion) return;

    if (video.paused) {
      setUserPaused(false);
      void video.play().catch(() => setIsPlaying(false));
    } else {
      setUserPaused(true);
      video.pause();
    }
  }

  return (
    <>
      <div ref={heroRef} className="hero-reel" aria-hidden="true">
        <video
          ref={videoRef}
          className="hero-reel-video"
          autoPlay
          loop
          muted
          playsInline
          preload="none"
          poster="/editorial/studio-coding-process-poster.webp"
          onPlay={() => setIsPlaying(true)}
          onPause={() => setIsPlaying(false)}
        >
          {canPlayMotion ? (
            <source src="/editorial/studio-coding-process.mp4" type="video/mp4" />
          ) : null}
        </video>
      </div>
      {canPlayMotion ? (
        <button
          type="button"
          className="hero-reel-control"
          onClick={togglePlayback}
          aria-pressed={isPlaying}
          aria-describedby="hero-reel-status"
        >
          {isPlaying ? "Pause background motion" : "Play background motion"}
        </button>
      ) : null}
      <span id="hero-reel-status" className="sr-only" aria-live="polite">
        {canPlayMotion
          ? isPlaying
            ? "Background video playing."
            : "Background video paused."
          : "Background motion is disabled."}
      </span>
    </>
  );
}
