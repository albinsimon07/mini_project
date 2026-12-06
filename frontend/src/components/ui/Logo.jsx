export default function Logo({ compact = false }) {
  return (
    <span className="logo">
      <span className="logo__mark" aria-hidden="true">
        QC
      </span>
      {!compact && (
        <span className="logo__text">
          Query Convertor
        </span>
      )}
    </span>
  )
}
