// wear(look) puts a whole look on a face in one call; every part it leaves as it is costs nothing.
import { AvatarElement } from "./extension-host.js";
import { setAttribute } from "./shared.js";

const write = (face, name, value) => {
  if (value === null) face.removeAttribute(name);
  else setAttribute(face, name, String(value));
};

// How quickly the ball comes to rest: 14 at no bounce, 5.6 halfway, 2.24 at the most.
const damping = (bounce) => 5.6 * 2.5 ** ((50 - bounce) / 50);

AvatarElement.prototype.wear = function (look) {
  const { antenna, habits } = look;
  const worn = JSON.stringify([look.shape, look.tune]);
  const settings = JSON.stringify(antenna);
  if (this._wornAntenna !== settings) {
    this._wornAntenna = settings;
    this.configure({ antenna: { radius: antenna.size, damping: damping(antenna.bounce) } });
  }
  write(this, "antenna", antenna.shown ? null : "false");
  if (this._wornShape !== worn) {
    this._wornShape = worn;
    this.setHeadShape(look.shape, look.tune);
  }
  write(this, "skin", look.skin);
  write(this, "color", look.color);
  write(this, "eye-color", look.eyeColor);
  write(this, "eye-style", look.eyeStyle === "sharp" ? "sharp" : null);
  write(this, "view", look.view);
  write(this, "voice-look", look.voiceLook);
  write(this, "petting", habits.petting);
  write(this, "press-squeeze", habits.squeeze);
  write(this, "antenna-drag", habits.tug);
  write(this, "auto-sleep", habits.sleepAfter ? habits.sleepAfter * 1000 : null);
  write(this, "wake-on", habits.wakeOn);
  if (this._idleGaze !== habits.lookAround) this.setIdleGaze(habits.lookAround);
  if ((this._pointerFollowEnabled ?? true) !== habits.followPointer)
    this.setPointerFollow(habits.followPointer);
  this._moments = look.moments;
  return this;
};
