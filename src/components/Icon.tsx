import { iconSvg } from '../markers';
import type { MarkerType } from '../types';

export default function Icon({ type, size = 22 }: { type: MarkerType; size?: number }) {
  return <span className="icon" dangerouslySetInnerHTML={{ __html: iconSvg(type, size) }} />;
}
