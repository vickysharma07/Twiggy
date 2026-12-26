export default function Brand({ size = 38, onClick }: { size?: number; onClick?: () => void }) {
  return (
    <div className="brand" onClick={onClick} style={{ cursor: onClick ? "pointer" : "default" }}>
      <img src="/brand/logo-mark.png" alt="" height={size} style={{ height: size, width: "auto" }} />
      <span style={{ fontSize: size * 0.68 }}>twiggy</span>
    </div>
  );
}
