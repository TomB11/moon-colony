package com.mooncolony.rules;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;

import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

/** Replays games recorded from the balance simulator, so the game plays by the numbers that were balanced. */
class SimulatorTraceTest {

    /** {@code +shop@1:-2} builds, {@code *1:-2} upgrades and {@code -1:-2} demolishes; {@code ^} expands. */
    private static final Pattern ACTION = Pattern.compile("([+*-])(?:(\\w+)@)?(-?\\d+):(-?\\d+)");

    private final ColonyRules rules = new ColonyRules(Balance.load(),
            new ReleaseLimits(9, 5, Set.of("school", "small_office", "office_tower", "company_hq")));

    @ParameterizedTest
    @ValueSource(strings = {"balanced", "compact", "careless", "offices", "crisis"})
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
                    colony.grid(), colony.shortagePenalty(), colony.daysWithoutShortage(), colony.mission(),
                    colony.emergencyUsed() ? 1 : 0, colony.examDays(),
                    colony.finishedDay() == null ? 0 : colony.finishedDay()})
                    .as("day %s", f[1])
                    .containsExactly(new double[] {num(f[1]), num(f[3]), num(f[4]), num(f[5]), num(f[6]), num(f[7]),
                            num(f[8]), num(f[9]), num(f[10]), num(f[11]), num(f[12])}, org.assertj.core.data.Offset.offset(0.05));
        }
        assertThat(days).isGreaterThan(80);
    }

    private Colony act(Colony colony, String action) {
        if (action.isEmpty()) {
            return colony;
        }
        if (action.equals("^")) {
            return rules.expand(colony);
        }
        var parts = ACTION.matcher(action);
        assertThat(parts.matches()).as(action).isTrue();
        int row = Integer.parseInt(parts.group(3));
        int col = Integer.parseInt(parts.group(4));
        return switch (action.charAt(0)) {
            case '+' -> rules.build(colony, parts.group(2), row, col);
            case '-' -> rules.demolish(colony, row, col);
            default -> rules.upgrade(colony, row, col);
        };
    }

    private static double num(String s) {
        return Double.parseDouble(s);
    }
}
