package com.mooncolony.colony;

import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import com.mooncolony.colony.ColonyService.ColonyNotFound;
import com.mooncolony.rules.Balance;
import com.mooncolony.rules.Balance.BuildingType;
import com.mooncolony.rules.Balance.Level;
import com.mooncolony.rules.Balance.Offset;
import com.mooncolony.rules.Colony;
import com.mooncolony.rules.Colony.PlacedBuilding;
import com.mooncolony.rules.ColonyRules;
import com.mooncolony.rules.ColonyStats;
import com.mooncolony.rules.Effect;
import com.mooncolony.rules.Missions.MissionStatus;
import com.mooncolony.rules.Previews.PlotPreview;
import com.mooncolony.rules.Previews.UpgradePreview;
import com.mooncolony.rules.RuleViolation;
import com.mooncolony.rules.Town.HomeMood;
import com.mooncolony.rules.Town.Stars;

import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api")
class ColonyController {

    /** {@code reach} holds the plots that a building changes at each level, for buildings that change any. */
    record GameView(double secondsPerDay, List<Integer> speeds, double demolishRefund, List<BuildingType> buildings,
                    List<MissionReward> missions, Map<String, List<List<Offset>>> reach, Level level,
                    double emergency) {}

    record MissionReward(String id, double reward) {}

    /** How the level ended. {@code seen} is false until the player has been told. */
    record Finish(int day, int stars, boolean seen) {}

    /** {@code mission} is null when all are done and {@code finish} until then. */
    record ColonyView(UUID id, int day, double money, int colonists, int grid, int daysWithoutShortage,
                      MissionStatus mission, int missionsDone, boolean emergencyUsed, Finish finish,
                      List<BuildingView> buildings, ColonyStats stats) {}

    /**
     * {@code upgrade} is null at the top level, {@code home} when it is not a home and {@code stars} when it has none.
     */
    record BuildingView(String type, int row, int col, int level, Effect gives, UpgradePreview upgrade,
                        HomeMood home, Stars stars) {}

    record NextDay(int fromDay) {}

    record NewBuilding(String type, int row, int col) {}

    record Upgrade(int fromLevel) {}

    record Expand(int fromGrid) {}

    private final ColonyService colonies;
    private final ColonyRules rules;
    private final Balance balance;

    ColonyController(ColonyService colonies, ColonyRules rules, Balance balance) {
        this.colonies = colonies;
        this.rules = rules;
        this.balance = balance;
    }

    @GetMapping("/game")
    GameView game() {
        return new GameView(balance.time().secondsPerDay(), balance.time().speeds(), balance.demolishRefund(),
                rules.availableBuildings(),
                balance.missions().stream().map(m -> new MissionReward(m.id(), m.reward())).toList(),
                rules.availableBuildings().stream().filter(b -> !balance.reach().plots(b, 1).isEmpty())
                        .collect(Collectors.toMap(BuildingType::id, this::reach)), balance.level(), balance.emergency().amount());
    }

    private List<List<Offset>> reach(BuildingType type) {
        return IntStream.rangeClosed(1, balance.upgrades().maxLevel())
                .mapToObj(level -> balance.reach().plots(type, level)).toList();
    }

    @PostMapping("/colonies")
    @ResponseStatus(HttpStatus.CREATED)
    ColonyView create() {
        return view(colonies.create());
    }

    @GetMapping("/colonies/{id}")
    ColonyView get(@PathVariable UUID id) {
        return view(colonies.get(id));
    }

    @PostMapping("/colonies/{id}/days")
    ColonyView advanceDay(@PathVariable UUID id, @RequestBody NextDay request) {
        return view(colonies.advanceDay(id, request.fromDay()));
    }

    @PostMapping("/colonies/{id}/buildings")
    ColonyView build(@PathVariable UUID id, @RequestBody NewBuilding request) {
        return view(colonies.build(id, request.type(), request.row(), request.col()));
    }

    @PostMapping("/colonies/{id}/buildings/{row}/{col}/upgrade")
    ColonyView upgrade(@PathVariable UUID id, @PathVariable int row, @PathVariable int col,
                       @RequestBody Upgrade request) {
        return view(colonies.upgrade(id, row, col, request.fromLevel()));
    }

    @GetMapping("/colonies/{id}/plots/{type}")
    List<PlotPreview> plots(@PathVariable UUID id, @PathVariable String type) {
        return rules.previewPlots(colonies.get(id), type);
    }

    @DeleteMapping("/colonies/{id}/buildings/{row}/{col}")
    ColonyView demolish(@PathVariable UUID id, @PathVariable int row, @PathVariable int col) {
        return view(colonies.demolish(id, row, col));
    }

    @PostMapping("/colonies/{id}/expansion")
    ColonyView expand(@PathVariable UUID id, @RequestBody Expand request) {
        return view(colonies.expand(id, request.fromGrid()));
    }

    @PostMapping("/colonies/{id}/finish-seen")
    ColonyView finishSeen(@PathVariable UUID id) {
        return view(colonies.finishSeen(id));
    }

    @ExceptionHandler
    ProblemDetail ruleBroken(RuleViolation e) {
        var problem = ProblemDetail.forStatus(HttpStatus.CONFLICT);
        problem.setProperty("code", e.code());
        return problem;
    }

    @ExceptionHandler(ColonyNotFound.class)
    ProblemDetail notFound() {
        var problem = ProblemDetail.forStatus(HttpStatus.NOT_FOUND);
        problem.setProperty("code", "COLONY_NOT_FOUND");
        return problem;
    }

    private ColonyView view(Colony c) {
        var survey = rules.survey(c);
        return new ColonyView(c.id(), c.day(), c.money(), c.colonists(), c.grid(), c.daysWithoutShortage(),
                rules.mission(c), c.mission(), c.emergencyUsed(),
                c.finishedDay() == null ? null
                        : new Finish(c.finishedDay(), balance.level().stars(c.finishedDay()), c.finishSeen()),
                c.buildings().stream().map(b -> view(survey, b)).toList(), rules.stats(c));
    }

    private BuildingView view(ColonyRules.Survey survey, PlacedBuilding b) {
        return new BuildingView(b.type(), b.row(), b.col(), b.level(), survey.contribution(b),
                survey.previewUpgrade(b), survey.mood(b), survey.stars(b));
    }
}
