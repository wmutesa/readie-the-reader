// 3D avatars and reaction icons from Microsoft Fluent Emoji (MIT, see avatars/LICENSE-fluentui-emoji.txt).
// Bundled with the app: never fetched at runtime.
import ana from "../avatars/ana.png";
import brow from "../avatars/brow.png";
import bulb from "../avatars/bulb.png";
import hand from "../avatars/hand.png";
import ines from "../avatars/ines.png";
import kofi from "../avatars/kofi.png";
import leo from "../avatars/leo.png";
import maya from "../avatars/maya.png";
import sam from "../avatars/sam.png";
import think from "../avatars/think.png";

/** Avatar images by file name (see design/avatars/README.md for who is who). */
export const avatarImages = { maya, leo, sam, ines, kofi, ana } as const;
export type AvatarImage = keyof typeof avatarImages;

/** Small reaction badges shown bottom-right of an avatar. */
export const reactionImages = {
  hand, // wants to speak
  thinking: think, // lost / thinking it over
  doubtful: brow, // raised eyebrow
  idea: bulb, // has an idea
} as const;
export type Reaction = keyof typeof reactionImages;
