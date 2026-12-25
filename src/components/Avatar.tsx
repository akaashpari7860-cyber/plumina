import type { FC } from 'hono/jsx';

interface AvatarProps {
  name: string;
  color: string;
  url?: string | null;
  size?: 'sm' | 'md' | 'lg';
}

function getInitials(name: string): string {
  return (
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || 'P'
  );
}

export const Avatar: FC<AvatarProps> = ({ name, color, url, size = 'md' }) => {
  const sizeClass = size === 'lg' ? 'avatar-circle avatar-lg' : size === 'sm' ? 'avatar-circle avatar-sm' : 'avatar-circle';
  if (url) {
    return (
      <img
        src={url}
        alt={name}
        class={`${sizeClass} avatar-img`}
        loading="lazy"
        referrerpolicy="no-referrer"
      />
    );
  }
  return (
    <span class={sizeClass} style={`background:${color};`} aria-hidden="true">
      {getInitials(name)}
    </span>
  );
};
