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
import type { Project } from "@/lib/site";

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

export function StudioPortrait() {
  const portraitRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotionPreference();
  const { scrollYProgress } = useScroll({
    target: portraitRef,
    offset: ["start 0.35", "end start"],
  });
  const lidRotation = useTransform(scrollYProgress, [0, 0.7], [0, -13]);
  const staticLidRotation = useMotionValue(0);

  return (
    <div ref={portraitRef} className="work-portrait">
      <HeadLayers lidRotation={reduceMotion ? staticLidRotation : lidRotation} />
    </div>
  );
}

export function ProjectStage({ screens }: { screens: Project["screens"] }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotionPreference();
  const { scrollYProgress } = useScroll({
    target: stageRef,
    offset: ["start end", "end start"],
  });
  const proofY = useTransform(scrollYProgress, [0, 1], [22, -22]);
  const proofScale = useTransform(scrollYProgress, [0, 0.5], [0.95, 1]);

  return (
    <div
      ref={stageRef}
      className={screens.tablet ? "story-stage story-stage--devices" : "story-stage"}
    >
      <motion.div
        className="story-proof"
        style={reduceMotion ? undefined : { y: proofY, scale: proofScale }}
      >
        <div className="story-proof-web">
          <div className="browser-bar" aria-hidden="true">
            <span />
            <span />
            <span />
            <small>{screens.windowLabel}</small>
          </div>
          <Image
            src={screens.web.src}
            alt={screens.web.alt}
            width={screens.web.width}
            height={screens.web.height}
            sizes="(max-width: 1080px) 88vw, 45vw"
          />
        </div>
        {screens.tablet ? (
          <div className="story-device story-device-tablet" aria-hidden="true">
            <span>iPad</span>
            <Image
              src={screens.tablet.src}
              alt=""
              width={screens.tablet.width}
              height={screens.tablet.height}
              sizes="(max-width: 1080px) 42vw, 20vw"
            />
          </div>
        ) : null}
        <div className="story-device story-device-phone" aria-hidden="true">
          {screens.phone.label ? <span>{screens.phone.label}</span> : null}
          <Image
            src={screens.phone.src}
            alt=""
            width={screens.phone.width}
            height={screens.phone.height}
            sizes="(max-width: 1080px) 20vw, 10vw"
          />
        </div>
      </motion.div>
    </div>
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
