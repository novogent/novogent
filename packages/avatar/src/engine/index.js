// Adapted code; its license notice is in THIRD_PARTY_NOTICES.md under "Bot avatar engine".
// The order matters: a later module wraps what an earlier one installed on the element.
import { AvatarElement } from "./extension-host.js";
import "./settings.js";
import "./actions.js";
import "./antenna.js";
import "./waiting.js";
import "./voice.js";
import "./inspect.js";
import "./failure.js";
import "./love.js";
import "./random.js";
import "./head-shape.js";
import "./gestures.js";
import "./skins.js";
import "./expressions.js";
import "./body-motion.js";
import "./petting.js";
import "./view-3d.js";
import "./runtime.js";
// After the runtime: it hands the face back before other calls go ahead.
import "./big-expressions.js";
import "./voice-look.js";
import "./eye-color.js";
// Last, so it rounds whatever the other modules drew this frame.
import "./round-eyes.js";
import "./moments.js";
import "./look.js";

// Defined last: the browser keeps the lifecycle callbacks the class has at this moment.
if (!customElements.get("ng-avatar")) customElements.define("ng-avatar", AvatarElement);

export { pictureOf } from "./picture.js";
export { loadSkins, skinColor, takesEyeColor } from "./skins.js";
export { AvatarElement };
