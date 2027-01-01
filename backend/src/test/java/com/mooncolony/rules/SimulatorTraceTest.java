package com.mooncolony.rules;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;

import com.mooncolony.rules.Colony.PlacedBuilding;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Replays games recorded from the balance simulator, so the game plays by the numbers that were balanced. */
class SimulatorTraceTest {

    private final ColonyRules rules = new ColonyRules(Balance.load(), ReleaseLimits.NONE);

    @ParameterizedTest
    @ValueSource(strings = {"balanced", "crisis", "compact"})
    void playsTheSameGameAsTheSimulator(String scenario) throws IOException {
        var colony = rules.newColony(UUID.randomUUID());
        int days = 0;
        for (String line : Files.readAllLines(Path.of("src/test/resources/simulator-trace.csv"))) {
            String[] f = line.split(",");
            if (!f[0].equals(scenario)) {
                continue;
            }
            for (String action : f[2].split(" ")) {
                colony = act(colony, action);
            }
            colony = rules.advanceDay(colony);
            days++;
            assertThat(new double[] {colony.day(), colony.money(), colony.colonists(), rules.stats(colony).morale(),
                    colony.grid(), colony.shortagePenalty(), colony.daysWithoutShortage()})
                    .as("day %s", f[1])
                    .containsExactly(new double[] {num(f[1]), num(f[3]), num(f[4]), num(f[5]), num(f[6]), num(f[7]),
                            num(f[8])}, org.assertj.core.data.Offset.offset(0.05));
        }
        assertThat(days).isGreaterThan(80);
    }

    private Colony act(Colony colony, String action) {
        if (action.isEmpty()) {
            return colony;
        }
        String type = action.substring(1);
        return switch (action.charAt(0)) {
            case '+' -> buildAnywhere(colony, type);
            case '-' -> {
                var b = colony.buildings().stream().filter(p -> p.type().equals(type)).findFirst().orElseThrow();
                yield rules.demolish(colony, b.row(), b.col());
            }
            case '*' -> {
                var b = colony.buildings().get(Integer.parseInt(type));
                yield rules.upgrade(colony, b.row(), b.col());
            }
            default -> rules.expand(colony);
        };
    }

    private Colony buildAnywhere(Colony colony, String type) {
        int reach = colony.grid() / 2;
        for (int row = -reach; row <= reach; row++) {
            for (int col = -reach; col <= reach; col++) {
                int r = row;
                int c = col;
                if (colony.buildings().stream().noneMatch((PlacedBuilding b) -> b.isAt(r, c))) {
                    return rules.build(colony, type, r, c);
                }
            }
        }
        throw new AssertionError("no free plot");
    }

    private static double num(String s) {
        return Double.parseDouble(s);
    }
}
