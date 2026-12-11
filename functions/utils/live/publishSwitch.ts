// functions/utils/live/publishSwitch.ts
//
// The server half of the publishRounds switch (src/lib/features.ts), which the functions cannot read. While it is
// unset, the publish and unpublish routes answer 404 and the console shows no control. Turn it on in the same change
// as publishRounds; test/unit/publish-rounds-switch.test.ts holds the two equal. Each route reads it inside the
// request, never copied into a variable, so a test can turn it on through a getter on this module.
export const PUBLISH_ROUNDS_ON = false
