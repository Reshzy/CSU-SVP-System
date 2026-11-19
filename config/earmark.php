<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Earmark Queue Age Warning
    |--------------------------------------------------------------------------
    |
    | Pending requests that have waited this many working days in Budget Office
    | review are highlighted in the earmark queue. The campus has not set an
    | official turnaround target yet (spec question Q-6).
    |
    */

    'age_warning_days' => (int) env('EARMARK_AGE_WARNING_DAYS', 3),

];
