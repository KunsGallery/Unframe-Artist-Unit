import { boxIn, roomFront, roomImage, roomLight, roomPicture, type Hanging, type WorkSize } from "./rooms";
import "./room-preview.css";

/**
 * The room with the work on its wall. The work is the original picture, only scaled.
 * Where the room has them, its own light and shadows fall over the work, and what
 * stands in front of the wall is drawn over it again.
 */
export function RoomScene({ hanging, size, src, alt }: { hanging: Hanging; size: WorkSize; src: string; alt: string }) {
  const { room } = hanging, box = boxIn(hanging, size), picture = roomPicture(room);
  const percent = (value: number) => `${value * 100}%`;
  const place = { left: percent(box.left), top: percent(box.top), width: percent(box.width), height: percent(box.height) };
  return <div className={`room-scene${room.height > room.width ? " is-tall" : ""}`} style={{ ["--cm" as string]: `${100 / room.width}cqw`, ["--ratio" as string]: room.width / room.height, aspectRatio: `${room.width} / ${room.height}` }}>
    <img className="room-scene-wall" src={roomImage(room)} alt="" width={picture.width} height={picture.height} />
    <img className="room-scene-work" src={src} alt={alt} style={place} />
    {room.light && <span className="room-scene-light" style={place} aria-hidden="true">
      <img src={roomLight(room)} alt="" style={{ left: percent(-box.left / box.width), top: percent(-box.top / box.height), width: percent(1 / box.width), height: percent(1 / box.height) }} />
    </span>}
    {room.front && <img className="room-scene-front" src={roomFront(room)} alt="" aria-hidden="true" />}
  </div>;
}
