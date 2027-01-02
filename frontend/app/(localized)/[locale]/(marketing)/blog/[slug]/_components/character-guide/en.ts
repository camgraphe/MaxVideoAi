export const en = {
  accent: 'Consistent AI Characters',
  create: 'Create a character',
  choose: 'Compare models',
  library: 'Open my characters',
  nav: ['Portrait', 'Looks', 'Switch models', 'Models', 'Next shot', 'More films', 'Fix a shot', 'Troubleshooting'],
  hero: ['Original portrait', 'Backlot', 'Cargo plane'],
  intro:
    'Cover Sol’s red cap with your thumb. Can you still tell it’s him? We gave HappyWan and Seedance the same portrait. When the jacket or the location changes, that first photo is still our best check on the face.',
  portrait: 'Start with one good portrait',
  steps: [
    'In **Character Studio**, add a photo or drawing you have permission to use under **Identity**. Starting from an idea? Choose **Explore → Start from scratch**.',
    'Select **Portrait**. Give the face enough light to see both eyes, the jaw and the hairline. Keep hands away from the face. Check the price, then choose **Generate character**.',
    'Under **My images**, choose **Save character**, name your character and save. You’ll find them in **My characters**.',
  ],
  saved:
    'Can’t find the character? “Save to My media” keeps the picture. Go back to My images and choose “Save character” for the reusable identity.',
  extendMode: 'Extend',
  screenNote: '',
  screens: ['Explore', 'Saved character'],
  academy: 'Follow the steps on screen',
  prompts: ['Portrait brief', 'New pose', 'Bank scene · adapted prompt', 'Next shot', 'Popcorn · adapted prompt'],
  portraitPrompt:
    'Cast an adult projectionist for a late-night cinema. Short black curls, one eyebrow that lifts higher than the other, a crooked half-smile. Waist up, looking straight at us, even daylight, a plain wall behind her. Keep both ears and the collar of her work shirt in view.',
  looks: 'One face, different poses and outfits',
  outfit: 'Change the clothes first',
  clothes: [
    'In **My characters**, open the original identity and choose **New look**. Add a **Clothing reference**. If someone else is wearing the jacket, say which details you want from the garment. Keep the pose and lighting familiar for this first check.',
    'Review the quote, generate the look, then compare the eyes and chin with the original. Happy with it? Choose **Save look**. Start each outfit from the original identity so a small change doesn’t follow you through the whole wardrobe.',
  ],
  sheet: 'Now change the angle',
  views: [
    'Choose **Character sheet** to check four full-body views. Include the close-ups to compare her face from those same angles. Check the profile against the front view before you use it.',
    'For three poses, bring your approved look into **Image** with a model that accepts an image reference. Reuse that file three times. Change just the action. If you have a grid, crop out the one panel closest to your next shot.',
  ],
  sheetCaption: 'Another character · Four body views and four close-ups',
  sheetLink: 'Build a character sheet',
  image: 'Try in Image',
  posePrompt:
    'Use the attached portrait for her face and the second photo for the burgundy jacket, including its gold piping. Keep her curls and uneven eyebrows. Show her in profile, leaning across the ticket counter to slide a ticket under the glass. Keep her face clear of her hand.',
  transfer: 'Take the same character into a second model',
  casting: 'You and I know who Sol is. A new model needs his portrait.',
  source:
    'For the backlot take, we gave **HappyWan** the portrait at the top of the page and six seconds of his voice. For the bank scene, we gave **Seedance 2.6** those same two files and three more pictures to guide the action. Listen to both takes. Even with the same sample, the delivery changes.',
  voice: 'Original voice reference · 6 s',
  watch: 'See the prompt and references',
  tryPortrait: 'Try with your portrait',
  refs: 'The three extra pictures for the bank scene',
  actions: ['The slide', 'Eye line', 'Change of height'],
  directing: [
    [
      'Bring the file',
      'In **Create → Video**, choose your model below Prompt. Open **References → Images**. Upload the portrait first or choose it from Media. Check the thumbnail.',
    ],
    [
      'Give each file a job',
      'Add the scene pictures separately. Check their order. If the model accepts audio, add a voice sample you can use and say whose voice it guides.',
    ],
    [
      'Free the opening shot',
      'Leave the first and last frame slots empty here. We wanted to start on a moving bag. The portrait tells the model who to cast. It would make a very odd opening shot for a robbery.',
    ],
  ],
  bankPrompt:
    'Use Image 1 for the filmmaker’s face, stubble, backward red cap and blue jacket. Audio 1 guides only his voice. Use Images 2–4 for the slide, the confrontation and the change in height. Open on the moving bag. Keep the filmmaker on the left and the robber on the right. Have the robber ask “Who are you talking to?” twice. First he suspects a hidden wire. The second time he’s worried the filmmaker hit his head.',
  dialogue: 'Listen for the same question twice. Just changing what the robber thinks changes the way he says it.',
  checks:
    'Check the duration, framing, sound and price before generating. Open the result in Activity and replay the turn toward the other actor. That’s where you’ll get a useful profile to compare with the portrait.',
  pick: 'Which model should you try?',
  recommendations: [
    'For a returning host who talks to camera, we’d start with **HappyWan** and a portrait. When a second actor comes in and we need to get the camera in the right place, we’d use **Seedance 2.6** with a few pictures to guide the action.',
    'Moving to **Kling 4.5 Preview**? Use the portrait in Image to put your character in the new scene first. Check the face and save that still. Give Kling the still as its opening frame and ask for the movement.',
  ],
  filters: ['All models', 'Portrait', 'Portrait + voice', 'Opening frame'],
  columns: ['Model', 'What to give it', 'Length', 'Try in Create'],
  modes: ['References', 'Image to video'],
  try: 'Try',
  all: 'All models',
  uses: {
    happywan:
      'A portrait and voice for a recurring host. Separate the delivery instructions from the words in the sample.',
    seedance: 'One portrait per speaking role. Assign the dialogue by name and add the scene pictures separately.',
    wan: 'A portrait and a separate coat photo. Tell it which one supplies the face and which one supplies the wardrobe.',
    prime: 'A presenter and a product photo. Specify the hand holding it and when the label should face the camera.',
    kling:
      'A portrait for identity and an optional first frame for composition. Keep the same screen direction when you change angle.',
    preview:
      'A finished first frame with the right face and wardrobe. Add an end frame for a specific final pose. No separate portrait slot here.',
    previous:
      'An approved scene still. Describe the movement between that pose and the expression you want at the end.',
    minimax:
      'A portrait and an opening frame. For a speaking close-up, add a clean voice sample and keep the first gesture small.',
  },
  note: 'Checked January 2, 2027. Filters apply to the modes shown. “Portrait + voice” accepts a separate audio sample. Times are per clip. Check the quote in Create.',
  duo: 'What if there are two of them?',
  partners:
    'In **Every Floor**, we assigned one picture to Sol, one to Nova, one to the city and one to the car. When the shot gets crowded, give each person a job. Nova drives. Sol needs to find his seat belt. That tells the model whose hands belong on the controls.',
  cuts: 'With Seedance 2.6 or Kling 4.5 Preview, you can ask for several shots in one prompt to help keep the same faces across cuts.',
  roles: ['Sol · result', 'Nova · driver', 'Setting', 'Vehicle'],
  duoNote: 'Sol’s portrait at the top was Image 1. The taxi close-up is the result. Images 2–4 are the other inputs.',
  attach: 'How to attach references',
  keep: 'Which frame would you keep?',
  snow: 'Imagine your next shot is a close-up on the beach. Which frame from **Stay With the Bag** would you use to keep the right amount of snow on Sol’s cap? Try the four frames below. We’d use the original portrait for his face and one frame from this take for the state of his clothes.',
  tips: [
    'Clear face, original jacket. Perfect for another angle in the plane. Too early for the snow.',
    'Great for the transition between locations. Pick another frame for identity. There’s barely a face here.',
    'A good second angle on the slope. The grip and direction of travel matter more than eye contact here.',
    'Our pick for the beach. Use it for the wet jacket and snow on the cap. Attach the original portrait separately for his face.',
  ],
  reuse: [
    [
      'A new camera angle',
      'Pause on a sharp frame. Export a still from your video editor without the playback controls. In **References → Images**, add the portrait first and the still second. Explain which details to carry over.',
    ],
    [
      'The very next moment',
      'To open on that exact composition, place the still in the first frame slot. For a saved look, select it under **Media → Characters**, then **Animate this image → Start frame → Add**.',
    ],
    [
      'A little help from Milo',
      'If your Studio timeline offers **Attach frame**, pause on the shot and select it. Check the still in the draft. Ask Milo to keep the wet jacket and review the references in the quote.',
    ],
  ],
  nextPrompt:
    'Image 1 defines Sol’s face. Take the wet jacket, cap and patch of snow from Image 2. Move the camera down to sand level, facing him. He notices a crab on the bag, stops talking and glances down. A little snow slips off his cap when he tilts his head.',
  again: 'Bring him back next week',
  close:
    'Keep a clean close-up handy. For these three HappyWan shoots, we used a second portrait of Sol. The file stayed the same across all three. The room, light and objects changed. Swipe through the takes and check the face when he leans in.',
  shared: 'One close-up · three shoots',
  films: [
    'Give the flame its own job in the prompt. A portrait in neutral light lets you change the light on the actor without choosing a new reference for every location.',
    'We kept the close-up and used a few seconds of the host’s speech from The Small as a voice reference. A separate picture supplied the set. That’s how you bring back a host without rebuilding last week’s room.',
    'Give the room its own reference and tell the performer where to move. Check his face as he approaches the lens again. Save the original performance before you try any changes.',
  ],
  repair: 'When only a few seconds need fixing',
  edit: 'You’ve got a take you like. Then, for five seconds, the outfit is wrong. Cut out just that passage and leave a few frames on either side if you have room. In **HappyWan → Modify**, add the excerpt under **Video to modify**. Describe what changes and what stays. In your editor, line up the action before replacing the old section. Listen across both cuts.',
  tub: 'Can you change his uniform mid-scene?',
  popcorn: [
    'We used the first five seconds of the kitchen take and one photo of the tub. The original video supplied the face, so we didn’t add another portrait. Our five-second source came back three frames short at 24 fps. Check the end before cutting back to the original.',
    'At 1.65 seconds, watch the mouth as he raises the tub. Then check the fingers as he puts it down. If the hands slip, give the object a more precise action. Where does its weight rest? When does the hand let go?',
  ],
  modify: 'Edit a short passage',
  extend: 'How to extend a clip',
  tubPrompt:
    'Keep the speaker’s face, speech timing, camera path and kitchen from the source clip. Change his outfit to a burgundy cinema usher’s uniform and matching hat. Use the photo only for the popcorn tub. He supports its base, lifts it beside his face, then sets it down in time to snap his fingers.',
  stunt: 'What if you want to keep the stunt and cast a gorilla?',
  gorilla:
    'We gave HappyWan Modify the original chase and the gorilla’s portrait. Watch the landing, the run and the moment both hands hit the doors. For the ending we chose **Extend**, supplied the gorilla take and asked for seven more seconds. We specified the position of both hands and asked to see the other side of the doors. We joined the new segment to the chase in the edit.',
  recast: 'When to use Recast',
  why: 'To cast a saved character, open My characters and choose the portrait or look for Recast. Your choice of performance sets the model automatically.',
  methods: ['Match the take', 'New take'],
  timing: [
    'Choose one continuous MP4 or MOV shot at 24–60 fps, up to 100 MB. The video sets the framing and target duration. A 12-second passage sets a 12-second target.',
    'Choose new framing and duration. An optional video reference can be up to 15 seconds. Reference plus output must fit in 30 seconds. A 10-second guide leaves up to 20 seconds.',
  ],
  recastLink: 'Open Recast',
  methodLink: 'Compare the methods',
  troubleshoot: 'When the face still changes',
  train:
    'For a fast, wide shot, use the silhouette and jacket to check the match. Wait for the next clear view of the eyes before deciding whether to redo the face.',
  end: 'Try one more shot',
  challenge:
    'Have your character turn to someone just outside the frame. If you recognize them in profile, you’ve got a useful starting point for the rest of the scene.',
};
export type GuideCopy = typeof en;
