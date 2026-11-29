<?php

namespace App\Support;

/**
 * Fichas prontas para copiar. Exercícios pelo nome exato da biblioteca (Exercise).
 * Cada item: [nome, séries, repetições]. Repetições "30 s" / "10 min" = por tempo.
 */
class WorkoutTemplates
{
    /**
     * @return list<array{slug: string, name: string, level: string, days: int, description: string, workouts: list<array{title: string, items: list<array{0: string, 1: int, 2: string}>}>}>
     */
    public static function all(): array
    {
        return [
            [
                'slug' => 'iniciante-corpo-inteiro',
                'name' => 'Iniciante · corpo inteiro',
                'level' => 'Iniciante',
                'days' => 3,
                'description' => 'Um treino só, com máquinas, para aprender os movimentos. Faça em dias alternados.',
                'workouts' => [
                    ['title' => 'Corpo inteiro', 'items' => [
                        ['Bicicleta ergométrica', 1, '10 min'],
                        ['Leg press 45°', 3, '12'],
                        ['Supino na máquina', 3, '12'],
                        ['Puxada frontal aberta', 3, '12'],
                        ['Cadeira extensora', 3, '12'],
                        ['Mesa flexora', 3, '12'],
                        ['Desenvolvimento na máquina', 3, '12'],
                        ['Prancha', 3, '30 s'],
                    ]],
                ],
            ],
            [
                'slug' => 'em-casa',
                'name' => 'Em casa, sem equipamento',
                'level' => 'Iniciante',
                'days' => 3,
                'description' => 'Só com o peso do corpo e uma cadeira. Bom para começar ou para dias sem academia.',
                'workouts' => [
                    ['title' => 'Corpo inteiro em casa', 'items' => [
                        ['Polichinelo', 1, '5 min'],
                        ['Agachamento livre (peso corporal)', 3, '15'],
                        ['Flexão de braço', 3, '10'],
                        ['Ponte de glúteo', 3, '15'],
                        ['Mergulho no banco', 3, '10'],
                        ['Super-homem (lombar no solo)', 3, '12'],
                        ['Escalador (mountain climber)', 3, '20'],
                        ['Prancha', 3, '30 s'],
                    ]],
                ],
            ],
            [
                'slug' => 'ab-superiores-inferiores',
                'name' => 'AB · superiores e inferiores',
                'level' => 'Iniciante a intermediário',
                'days' => 4,
                'description' => 'A: parte de cima. B: pernas e glúteos. Alterne A e B, 4 vezes por semana.',
                'workouts' => [
                    ['title' => 'Superiores', 'items' => [
                        ['Supino reto com halteres', 3, '10-12'],
                        ['Puxada frontal aberta', 3, '10-12'],
                        ['Desenvolvimento com halteres', 3, '10-12'],
                        ['Remada baixa sentada (triângulo)', 3, '10-12'],
                        ['Rosca direta com halteres', 3, '12'],
                        ['Tríceps corda', 3, '12'],
                    ]],
                    ['title' => 'Inferiores', 'items' => [
                        ['Agachamento livre com barra', 4, '10'],
                        ['Leg press 45°', 3, '12'],
                        ['Cadeira extensora', 3, '12'],
                        ['Mesa flexora', 3, '12'],
                        ['Elevação pélvica com barra (hip thrust)', 3, '10'],
                        ['Panturrilha em pé (máquina)', 4, '15'],
                    ]],
                ],
            ],
            [
                'slug' => 'abc-classico',
                'name' => 'ABC clássico',
                'level' => 'Intermediário',
                'days' => 3,
                'description' => 'O mais usado nas academias: cada grupo muscular uma vez por semana (ou duas, fazendo ABCABC).',
                'workouts' => [
                    ['title' => 'Peito, ombro e tríceps', 'items' => [
                        ['Supino reto com barra', 4, '8-10'],
                        ['Supino inclinado com halteres', 3, '10'],
                        ['Crucifixo reto com halteres', 3, '12'],
                        ['Desenvolvimento com halteres', 3, '10'],
                        ['Elevação lateral com halteres', 3, '12'],
                        ['Tríceps pulley (barra)', 3, '12'],
                        ['Tríceps francês com halter', 3, '12'],
                    ]],
                    ['title' => 'Costas e bíceps', 'items' => [
                        ['Puxada frontal aberta', 4, '10'],
                        ['Remada curvada com barra', 3, '10'],
                        ['Remada unilateral com halter (serrote)', 3, '10'],
                        ['Pulldown com corda', 3, '12'],
                        ['Face pull', 3, '15'],
                        ['Rosca direta com barra', 3, '10'],
                        ['Rosca martelo', 3, '12'],
                    ]],
                    ['title' => 'Pernas', 'items' => [
                        ['Agachamento livre com barra', 4, '8-10'],
                        ['Leg press 45°', 4, '12'],
                        ['Cadeira extensora', 3, '12'],
                        ['Levantamento terra romeno', 3, '10'],
                        ['Mesa flexora', 3, '12'],
                        ['Panturrilha em pé (máquina)', 4, '15'],
                    ]],
                ],
            ],
            [
                'slug' => 'gluteos',
                'name' => 'Foco em glúteos',
                'level' => 'Intermediário',
                'days' => 3,
                'description' => 'Duas vezes pernas e glúteos por semana e um dia de superiores.',
                'workouts' => [
                    ['title' => 'Glúteo e posterior', 'items' => [
                        ['Elevação pélvica com barra (hip thrust)', 4, '10'],
                        ['Levantamento terra romeno', 3, '10'],
                        ['Agachamento búlgaro com halteres', 3, '10'],
                        ['Cadeira abdutora', 3, '15'],
                        ['Coice de glúteo no cabo', 3, '12'],
                        ['Mesa flexora', 3, '12'],
                    ]],
                    ['title' => 'Superiores', 'items' => [
                        ['Puxada frontal aberta', 3, '12'],
                        ['Supino reto com halteres', 3, '12'],
                        ['Remada baixa sentada (triângulo)', 3, '12'],
                        ['Desenvolvimento com halteres', 3, '12'],
                        ['Elevação lateral com halteres', 3, '15'],
                        ['Tríceps corda', 3, '12'],
                        ['Rosca alternada', 3, '12'],
                    ]],
                    ['title' => 'Quadríceps e glúteo', 'items' => [
                        ['Agachamento livre com barra', 4, '10'],
                        ['Leg press 45°', 3, '12'],
                        ['Passada (afundo andando)', 3, '12'],
                        ['Cadeira extensora', 3, '15'],
                        ['Cadeira abdutora', 3, '15'],
                        ['Panturrilha em pé (máquina)', 3, '15'],
                    ]],
                ],
            ],
            [
                'slug' => 'push-pull-legs',
                'name' => 'Push / Pull / Legs',
                'level' => 'Intermediário a avançado',
                'days' => 6,
                'description' => 'Empurrar, puxar e pernas. Feito duas vezes na semana (6 dias) para quem já treina há um tempo.',
                'workouts' => [
                    ['title' => 'Push (empurrar)', 'items' => [
                        ['Supino reto com barra', 4, '6-8'],
                        ['Desenvolvimento militar em pé', 3, '8'],
                        ['Supino inclinado com halteres', 3, '10'],
                        ['Elevação lateral no cabo', 3, '15'],
                        ['Crossover no cabo (polia alta)', 3, '12'],
                        ['Tríceps corda', 3, '12'],
                        ['Tríceps testa com barra W', 3, '10'],
                    ]],
                    ['title' => 'Pull (puxar)', 'items' => [
                        ['Levantamento terra', 3, '5'],
                        ['Barra fixa (pegada pronada)', 3, '8'],
                        ['Remada curvada com barra', 3, '8'],
                        ['Puxada com triângulo', 3, '10'],
                        ['Face pull', 3, '15'],
                        ['Rosca direta com barra W', 3, '10'],
                        ['Rosca martelo', 3, '12'],
                    ]],
                    ['title' => 'Legs (pernas)', 'items' => [
                        ['Agachamento livre com barra', 4, '6-8'],
                        ['Levantamento terra romeno', 3, '8'],
                        ['Leg press 45°', 3, '12'],
                        ['Cadeira flexora', 3, '12'],
                        ['Cadeira extensora', 3, '12'],
                        ['Panturrilha sentada', 4, '15'],
                        ['Abdominal no cabo (ajoelhado)', 3, '15'],
                    ]],
                ],
            ],
        ];
    }

    public static function find(string $slug): ?array
    {
        return collect(self::all())->firstWhere('slug', $slug);
    }
}
