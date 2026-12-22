import { boxIn, roomImage, type Hanging, type WorkSize } from "./rooms";
import "./room-preview.css";

/** The room with the work on its wall. The work is the original picture, only scaled. */
export function RoomScene({ hanging, size, src, alt }: { hanging: Hanging; size: WorkSize; src: string; alt: string }) {
  const box = boxIn(hanging, size);
  const percent = (value: number) => `${value * 100}%`;
  return <div className="room-scene" style={{ ["--cm" as string]: `${100 / hanging.room.width}cqw` }}>
    <img className="room-scene-wall" src={roomImage(hanging.room)} alt="" width={1800} height={1200} />
    <img className="room-scene-work" src={src} alt={alt} style={{ left: percent(box.left), top: percent(box.top), width: percent(box.width), height: percent(box.height) }} />
  </div>;
}
