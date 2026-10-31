import { avatarImages, reactionImages, type AvatarImage, type Reaction } from "./avatars";
import "./components.css";

export interface AvatarProps {
  /** Person's name: used as the accessible label and for initials when there is no image. */
  name: string;
  image?: AvatarImage;
  /** Text shown instead of an image (e.g. "You"). */
  initials?: string;
  /** Soft background behind the 3D avatar. */
  tint?: string;
  /** Person's color: the ring while speaking. */
  color?: string;
  size?: number;
  speaking?: boolean;
  reaction?: Reaction | null;
}

export function Avatar({
  name,
  image,
  initials,
  tint = "var(--wr-card)",
  color = "var(--wr-ink)",
  size = 38,
  speaking = false,
  reaction = null,
}: AvatarProps) {
  const badge = Math.round(size / 2);
  return (
    <span
      className={`wr-avatar${speaking ? " wr-avatar--speaking" : ""}`}
      style={{ width: size, height: size, ["--wr-avatar-color" as string]: color }}
      role="img"
      aria-label={reaction ? `${name}, ${reactionLabel[reaction]}` : name}
    >
      <span className="wr-avatar__circle" style={{ background: image ? tint : color }}>
        {image ? (
          <img src={avatarImages[image]} alt="" draggable={false} />
        ) : (
          <span className="wr-avatar__initials" style={{ fontSize: Math.max(9, size * 0.3) }}>
            {initials ?? name.slice(0, 2)}
          </span>
        )}
      </span>
      {reaction && (
        <img
          className="wr-avatar__badge"
          src={reactionImages[reaction]}
          alt=""
          style={{ width: badge, height: badge }}
          draggable={false}
        />
      )}
    </span>
  );
}

const reactionLabel: Record<Reaction, string> = {
  hand: "hand raised",
  thinking: "thinking",
  doubtful: "doubtful",
  idea: "has an idea",
};
