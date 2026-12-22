/**
 * Whether the person pressed something in this page or in a frame of it just now. A page somebody
 * else wrote asks for what only a person does (a message, a move, a photo) on a press; a browser
 * that cannot tell lets it through.
 */
export const isPressed = () => navigator.userActivation?.isActive !== false;
