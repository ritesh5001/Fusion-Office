/**
 * Short, common English words for passphrases: easy to spell, no homophones
 * that trip people up, nothing offensive. Duplicates are removed on load, and
 * entropy is always worked out from the real list size.
 */
const RAW = `
able acid acorn actor adapt adult agent agree ahead aisle alarm album alert alien alley alpha amber amend angle ankle apple april apron arena argue armor army arrow art aside atlas atom attic audio audit aunt autumn avoid awake award axis
bacon badge bagel baker bamboo banana band banjo barn basil basin basket batch beach beacon beam bean bear beard beaver bed beef beetle bell belt bench berry bike bird bison blade blank blaze blend bloom blue board boat body bolt bone bonus book boost boot border bottle bounce bowl brain branch brave bread brick bridge brief bring broom brush bubble bucket budget buffalo bugle build bulb bunch bundle burst butter button
cabin cable cactus cake camel camera camp canal candle candy canoe canvas canyon cape carbon card cargo carpet carrot cart castle catch cedar cell chalk charm chart chef cherry chess chest chick chief chimney chip choir chord cider cinema circle city civic claim clap class clay clerk cliff climb clock cloud clove clown coach coast cobra cocoa coconut code coffee coin comet comic coral corn cotton couch cougar count cousin cover cowboy crab craft crane crayon cream creek crisp crown crumb cube cup curry curve cushion cycle
daisy dance dawn deck delta denim depot desert desk detail dial diary diesel dinner disk dock doctor dolphin domain donkey door dove dragon drama drawer dream dress drift drill drink drum duck dune dust dwarf
eagle early earth easel echo edge eight elbow elder elect elk elm ember emerald empty engine enjoy entry envoy equal error essay ethics event exact exit extra
fabric face fairy falcon family fancy farm feast feather fence ferry fiber field fiesta figure film final finch fire fish flag flame flash fleet flint float flock flora flower flute focus fog folder forest fork fossil fountain fox frame fresh frost fruit fudge funnel
gadget galaxy garden garlic gate gauge gecko gentle giant ginger giraffe glacier glass globe glove glow goat gold golf goose gorilla grain grape graph grass gravel green grid grill guard guest guide guitar gulf
habit hammer hamster hand harbor harp harvest hatch hawk hazel heart hedge helmet herb hero heron hill hinge hippo hobby honey hood hook hope horizon horse hotel hound house humor hunt husky hydrant
icicle icon idea igloo image index indigo ink inlet input insect iris iron island ivory ivy
jacket jaguar jam jar jasmine jazz jeans jelly jewel jigsaw jog joke journal joy judge juice jumbo jungle jury
kale kayak kebab kennel kettle key kidney kilt kind king kiosk kite kitten kiwi knee knife knot koala
label ladder lake lamb lamp lance lantern laptop large laser latch lava lawn layer leaf lemon lens leopard letter level lever library lilac lily lime linen lion liquid list lizard llama lobby lobster locket lodge logic lotus lucky lunar lunch
machine magnet maize mango manor maple marble market mask meadow medal melody melon memo menu mercy meteor metro midday mile mill mimic mineral mint mirror mitten model monkey moon moose mosaic moss motor mountain mouse mud muffin mural museum music mustard
nail napkin native nature navy nectar needle nest net nickel night ninja noble noodle north note novel nugget number nurse nut nutmeg
oak oasis oath ocean octave olive omega onion opal opera orange orbit orchid organ otter outfit oval oven owl oxygen oyster
paddle page paint palace palm panda panel panther paper parade park parrot pasta patio peach peanut pearl pebble pecan pedal pelican pencil pepper piano picnic pigeon pillow pilot pine pioneer pizza planet plaza plum pocket poem polar pond pony poppy portal potato pottery powder prairie prism pulse pumpkin puppy puzzle pyramid
quail quart quartz queen quest quick quiet quill quilt quiz
rabbit raccoon radar radio radish raft rain rainbow raisin ranch range raven razor recipe reef relay remote rhino ribbon rice ridge ring river robin robot rocket rodeo roof rose rover ruby rudder rug ruler
saddle safari saga sail salad salmon salt sand sapphire satin sauce scarf school scout seal season seed shadow shark shelf shell shield ship shore shovel signal silk silver siren sketch skill sky slate sled slope smile snail snake snow soap socket sofa solar sonic soup spark sparrow spice spider spoon spring sprout square squid stable stage stamp star statue steam stone storm story stove straw stream street studio sugar summit sun sunset swan sweater swift syrup
table tablet taco tail talent tango tank target taxi teapot temple tennis tent thunder ticket tiger timber toast token tomato topaz torch tower toy track trail train tram travel tray treaty tree tribe trophy truck trumpet tulip tuna tunnel turtle tutor twig
ultra umbrella uncle union unit upper urban usher utility
vacuum valley valve vanilla vapor vase vault velvet venue verb vessel vest video village vine violin visa visitor vivid vocal volcano voyage
waffle wagon walnut walrus wand warm wasp water wave wax wealth weather wheat wheel whale whisk wick widget willow window wing winter wizard wolf wombat wood wool world wrist
xenon yacht yak yard yarn year yellow yeti yodel yogurt young zebra zero zesty zigzag zinc zipper zone zoo
`;

export const WORDS: readonly string[] = [...new Set(RAW.split(/\s+/).filter(Boolean))];
