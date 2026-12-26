import { useState, useEffect, useRef } from 'react';

/**
 * AnimatedCounter Component
 * Smoothly animates a number from 0 to target value using requestAnimationFrame
 * when the element scrolls into view.
 */
export default function AnimatedCounter({ target, duration = 2000, suffix = '+' }) {
  const [count, setCount] = useState(0);
  const [hasStarted, setHasStarted] = useState(false);
  const counterRef = useRef(null);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        // Trigger animation once the stats section is visible on screen
        if (entry.isIntersecting && !hasStarted) {
          setHasStarted(true);
        }
      },
      { threshold: 0.3 }
    );

    const el = counterRef.current;
    if (el) {
      observer.observe(el);
    }

    return () => {
      if (el) {
        observer.unobserve(el);
      }
    };
  }, [hasStarted]);

  useEffect(() => {
    if (!hasStarted) return;

    let startTime = null;
    const numericTarget = parseInt(target.replace(/[^0-9]/g, ''), 10);

    const animate = (currentTime) => {
      if (!startTime) startTime = currentTime;
      const progress = Math.min((currentTime - startTime) / duration, 1);
      
      // Easing function for smooth deceleration at the end
      const easeOutQuad = progress * (2 - progress);
      const currentVal = Math.floor(easeOutQuad * numericTarget);

      setCount(currentVal);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setCount(numericTarget);
      }
    };

    requestAnimationFrame(animate);
  }, [hasStarted, target, duration]);

  return (
    <span ref={counterRef} className="bna-stat-num">
      {count.toLocaleString()}{suffix}
    </span>
  );
}