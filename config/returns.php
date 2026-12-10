<?php

/**
 * Return policies by kind of product. A product's tier comes from its category name (keywords below);
 * anything that doesn't match is "standard". If an order has several items, the strictest policy wins.
 */
return [
    'seller_response_hours' => 48,   // seller has this long to accept before it goes to Flockr to decide
    'ship_back_days'        => 7,    // after the seller accepts, buyer has this long to send the item back
    'safety_net_hours'      => 24,   // after "release money now", wrong/damaged claims are still allowed this long
    'min_escrow_hours_left' => 24,   // when a return is cancelled, the seller's release timer never restarts with less than this
    'escrow_days'           => 3,

    'reasons' => [
        'size'        => ['label' => 'Wrong size / doesn\'t fit', 'fault' => false, 'proof' => false],
        'changed_mind'=> ['label' => 'Changed my mind',           'fault' => false, 'proof' => false],
        'damaged'     => ['label' => 'Arrived damaged',            'fault' => true,  'proof' => true],
        'wrong_item'  => ['label' => 'Wrong item sent',            'fault' => true,  'proof' => true],
        'defective'   => ['label' => 'Doesn\'t work / defective',  'fault' => true,  'proof' => true],
    ],

    'tiers' => [
        'standard'    => ['label' => 'Standard',        'days' => 7, 'reasons' => ['size', 'changed_mind', 'damaged', 'wrong_item'],
                          'summary' => 'Return within 7 days of delivery if it doesn\'t fit, you changed your mind, or it arrived damaged or wrong.'],
        'electronics' => ['label' => 'Electronics',     'days' => 7, 'reasons' => ['defective', 'damaged', 'wrong_item'],
                          'summary' => 'Return within 7 days if it\'s defective, damaged or the wrong item. No change-of-mind returns.'],
        'hygiene'     => ['label' => 'Hygiene & food',  'days' => 2, 'reasons' => ['damaged', 'wrong_item'],
                          'summary' => 'For hygiene reasons, only damaged or wrong items can be returned, within 2 days of delivery.'],
        'custom'      => ['label' => 'Made to order',   'days' => 7, 'reasons' => ['damaged', 'wrong_item', 'defective'],
                          'summary' => 'Made-to-order items can only be returned if damaged, defective or wrong. No change-of-mind returns.'],
    ],

    // category-name keywords → tier (first match wins; checked lowercase)
    'keywords' => [
        'hygiene'     => ['cosmetic', 'beauty', 'skincare', 'skin care', 'makeup', 'perfume', 'fragrance', 'hair care', 'food', 'snack', 'drink', 'grocer', 'underwear', 'lingerie', 'bra', 'swimwear', 'health'],
        'electronics' => ['electronic', 'phone', 'laptop', 'computer', 'gadget', 'appliance', 'audio', 'camera', 'gaming', 'accessories tech'],
        'custom'      => ['custom', 'made to order', 'bespoke', 'personalised', 'personalized', 'tailor'],
    ],
];
