/**
 * Reusable Lazy Image Component
 * Automatically applies native lazy loading, dimensions, and caching support.
 */
export default function LazyImage({ src, alt, className, width, height, ...props }) {
  return (
    <img
      src={src}
      alt={alt || ''}
      className={className || ''}
      width={width}
      height={height}
      loading="lazy" // Native browser lazy loading
      decoding="async" // Decodes off the main thread for instant rendering
      {...props}
    />
  );
}