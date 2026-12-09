/** A desktop-app style window frame used by every demo on the landing page. */
export default function Window({ title, status, dark = false, className = '', children, ...rest }) {
  return (
    <div className={`lp-win ${dark ? 'lp-win--dark' : ''} ${className}`} {...rest}>
      <div className="lp-win__bar">
        <span className="lp-win__dots" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
        <span className="lp-win__title">{title}</span>
        {status && <span className="lp-win__status">{status}</span>}
      </div>
      {children}
    </div>
  )
}

/** A small "live" indicator: pulsing yellow while running, green when done. */
export function LiveDot({ state = 'idle', children }) {
  return (
    <span className={`lp-live lp-live--${state}`}>
      <span className="lp-live__dot" aria-hidden="true" />
      {children}
    </span>
  )
}
