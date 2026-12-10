<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;


return new class extends Migration {
    private array $add = [
        'orders'   => ['column' => 'status', 'values' => ['return_requested', 'return_approved']],
        'disputes' => ['column' => 'status', 'values' => ['awaiting_buyer', 'awaiting_seller', 'awaiting_admin', 'closed']],
    ];

    public function up(): void
    {
        if (DB::connection()->getDriverName() !== 'pgsql') return;

        foreach ($this->add as $table => $cfg) {
            $name = "{$table}_{$cfg['column']}_check";
            $row = DB::selectOne(
                "select pg_get_constraintdef(c.oid) as def from pg_constraint c join pg_class t on t.oid = c.conrelid where t.relname = ? and c.conname = ?",
                [$table, $name]
            );
            if (!$row) continue; 

            preg_match_all("/'((?:[^']|'')*)'::/", $row->def, $m);
            $values = array_values(array_unique(array_merge($m[1] ?? [], $cfg['values'])));
            $list = implode(', ', array_map(fn ($v) => "'" . str_replace("'", "''", $v) . "'", $values));

            DB::statement("ALTER TABLE {$table} DROP CONSTRAINT {$name}");
            DB::statement("ALTER TABLE {$table} ADD CONSTRAINT {$name} CHECK ({$cfg['column']} IN ({$list}))");
        }
    }

    public function down(): void {}
};
