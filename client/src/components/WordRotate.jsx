import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

/**
 * Editorial word swap for the hero, adapted from Magic UI's Word Rotate.
 *
 * Changes from the original:
 * - Keeps cycling, and holds the last word a little longer so the full sentence lands.
 * - Screen readers hear only the final sentence; the moving words are hidden from them.
 * - The box is as wide as the longest word, so the line never jumps.
 * - Reduced motion: no animation, just the final word.
 * - Pickle motion: a no-bounce spring, a slight blur, rising like a flip board.
 */
export default function WordRotate({ words, interval = 1300, delay = 900, hold = 2600, className = '' }) {
  const reduce = useReducedMotion();
  const last = words.length - 1;
  const [index, setIndex] = useState(reduce ? last : 0);
  const [first, setFirst] = useState(true);

  useEffect(() => {
    if (reduce) {
      setIndex(last);
      return undefined;
    }
    const wait = index === last ? hold : index === 0 && first ? delay : interval;
    const t = setTimeout(() => {
      setFirst(false);
      setIndex((i) => (i + 1) % words.length);
    }, wait);
    return () => clearTimeout(t);
  }, [index, last, reduce, delay, interval, hold, first, words.length]);

  return (
    <span className={`relative inline-grid text-left align-baseline ${className}`}>
      <span className="sr-only">{words[last]}</span>
      {/* Invisible copies of every word reserve the width of the longest one. */}
      {words.map((w) => (
        <span key={w} aria-hidden="true" className="invisible col-start-1 row-start-1 pr-[0.1em]">
          {w}
        </span>
      ))}
      <span aria-hidden="true" className="col-start-1 row-start-1 overflow-hidden pr-[0.1em]">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={words[index]}
            className="block"
            initial={{ y: '0.6em', opacity: 0, filter: 'blur(6px)' }}
            animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
            exit={{ y: '-0.6em', opacity: 0, filter: 'blur(6px)' }}
            transition={{ type: 'spring', bounce: 0, duration: 0.55 }}
          >
            {words[index]}
          </motion.span>
        </AnimatePresence>
      </span>
    </span>
  );
}
