export function DoodleLoading({
  label,
  centered = false,
}: {
  label: string;
  centered?: boolean;
}) {
  return (
    <span
      className={
        centered ? "doodle-loading doodle-loading-centered" : "doodle-loading"
      }
      role="status"
    >
      <span className="doodle-loading-track" aria-hidden="true">
        <span className="doodle-loading-bug" />
      </span>
      <span>{label}</span>
    </span>
  );
}
