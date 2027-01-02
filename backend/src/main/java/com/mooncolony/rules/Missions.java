package com.mooncolony.rules;

import static com.mooncolony.rules.Balance.CITY_HALL;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.function.Function;

import com.mooncolony.rules.Balance.Mission;
import com.mooncolony.rules.Colony.PlacedBuilding;

/** The tasks Earth gives, one at a time and always in the same order. */
public class Missions {

    private final Balance balance;
    private final Function<Colony, ColonyStats> stats;

    public Missions(Balance balance, Function<Colony, ColonyStats> stats) {
        this.balance = balance;
        this.stats = stats;
    }

    /** {@code kind} says what is counted: HAS, COLONISTS, MORALE, CITY_HALL, GRID, HOME, STARS, INCOME, SUPPLY or DAYS. */
    public record Progress(String kind, double have, double need) {

        boolean met() {
            return have >= need;
        }
    }

    public record MissionStatus(int number, int of, String id, double reward, List<Progress> progress) {}

    /** Counts one more good day when the current mission has to last, or starts again. Called once at the end of a day. */
    Colony judgeDay(Colony colony) {
        if (colony.mission() >= balance.missions().size()
                || balance.missions().get(colony.mission()).days() == null) {
            return colony;
        }
        boolean good = progress(colony, balance.missions().get(colony.mission())).stream()
                .allMatch(p -> p.met() || p.kind().equals("DAYS"));
        return colony.withExamDays(good ? colony.examDays() + 1 : 0);
    }

    /** Pays every mission that is already met, one after another. */
    public Colony settle(Colony colony) {
        var settled = colony;
        while (settled.mission() < balance.missions().size()) {
            var mission = balance.missions().get(settled.mission());
            if (!progress(settled, mission).stream().allMatch(Progress::met)) {
                break;
            }
            settled = settled.withMissionPaid(mission.reward(),
                    settled.mission() + 1 == balance.missions().size());
        }
        return settled;
    }

    /** The current mission, or null when all are done. */
    public MissionStatus status(Colony colony) {
        if (colony.mission() >= balance.missions().size()) {
            return null;
        }
        var mission = balance.missions().get(colony.mission());
        return new MissionStatus(colony.mission() + 1, balance.missions().size(), mission.id(), mission.reward(),
                progress(colony, mission));
    }

    private List<Progress> progress(Colony colony, Mission mission) {
        var town = new Town(balance, colony);
        var all = new ArrayList<Progress>();
        if (mission.has() != null) {
            all.add(new Progress("HAS",
                    mission.has().entrySet().stream().mapToLong(e -> Math.min(e.getValue(), count(colony, e))).sum(),
                    mission.has().values().stream().mapToInt(Integer::intValue).sum()));
        }
        if (mission.colonists() != null) {
            all.add(new Progress("COLONISTS", colony.colonists(), mission.colonists()));
        }
        if (mission.morale() != null) {
            all.add(new Progress("MORALE", town.morale(), mission.morale()));
        }
        if (mission.cityHall() != null) {
            int level = colony.buildings().stream().filter(b -> b.type().equals(CITY_HALL))
                    .mapToInt(PlacedBuilding::level).max().orElse(0);
            all.add(new Progress("CITY_HALL", level, mission.cityHall()));
        }
        if (mission.grid() != null) {
            all.add(new Progress("GRID", colony.grid(), mission.grid()));
        }
        if (mission.homeLevel() != null) {
            boolean found = colony.buildings().stream().filter(b -> b.level() >= mission.homeLevel()).map(town::mood)
                    .anyMatch(mood -> mood != null && mood.missing().isEmpty());
            all.add(new Progress("HOME", found ? 1 : 0, 1));
        }
        if (mission.stars() != null) {
            int best = colony.buildings().stream().filter(b -> mission.starsCategory() == null
                            || balance.building(b.type()).orElseThrow().category().equals(mission.starsCategory()))
                    .map(town::stars).filter(Objects::nonNull).mapToInt(Town.Stars::count).max().orElse(0);
            all.add(new Progress("STARS", best, mission.stars()));
        }
        if (mission.income() != null) {
            all.add(new Progress("INCOME", stats.apply(colony).net(), mission.income()));
        }
        if (mission.days() != null) {
            all.add(new Progress("SUPPLY", stats.apply(colony).shortage() ? 0 : 1, 1));
            all.add(new Progress("DAYS", colony.examDays(), mission.days()));
        }
        return all;
    }

    private static long count(Colony colony, Map.Entry<String, Integer> wanted) {
        return colony.buildings().stream().filter(b -> b.type().equals(wanted.getKey())).count();
    }
}
