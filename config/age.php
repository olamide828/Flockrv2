<?php

/**
 * Age rules. People under `adult_age` (and anyone whose age we don't know yet, including logged-out visitors)
 * don't see mature videos or restricted products. Words are matched as whole words, case-insensitively.
 * Add or remove words here, no code change needed.
 */
return [
    'adult_age' => 18,

    // Logged-out visitors can't prove their age. true = they don't see mature items (safer). false = they see everything.
    'guests_restricted' => true,
    'keywords'  => [
        'gun', 'guns', 'firearm', 'firearms', 'pistol', 'rifle', 'shotgun', 'ammo', 'ammunition', 'airsoft', 'taser', 'switchblade',
        'sex', 'sexual', 'sextoy', 'sex toy', 'vibrator', 'dildo', 'lubricant', 'erotic', 'porn', 'xxx', 'adult toy', 'fetish', 'nsfw',
        'viagra', 'aphrodisiac', 'stripper',
        'cigarette', 'cigarettes', 'tobacco', 'vape', 'vapes', 'shisha', 'hookah', 'weed', 'cannabis', 'marijuana',
        'alcohol', 'whisky', 'whiskey', 'vodka', 'liquor', 'gin', 'tequila', 'brandy', 'beer', 'wine',
    ],
];
