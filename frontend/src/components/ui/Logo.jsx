/** Brand mark: a tiny result table with its middle row selected. */
export default function Logo({ compact = false }) {
  return (
    <span className="logo">
      <span className="logo__mark" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      {!compact && <span className="logo__text">Query Convertor</span>}
    </span>
  )
}
