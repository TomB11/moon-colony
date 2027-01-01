package com.mooncolony.colony;

import java.util.List;
import java.util.UUID;

import com.mooncolony.colony.ColonyService.ColonyNotFound;
import com.mooncolony.rules.Balance;
import com.mooncolony.rules.Balance.BuildingType;
import com.mooncolony.rules.Colony;
import com.mooncolony.rules.Colony.PlacedBuilding;
import com.mooncolony.rules.ColonyRules;
import com.mooncolony.rules.ColonyStats;
import com.mooncolony.rules.RuleViolation;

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

    record GameView(double secondsPerDay, List<Integer> speeds, double demolishRefund, double waterPerColonist,
                    List<Double> levelMultipliers, List<BuildingType> buildings) {}

    record ColonyView(UUID id, int day, double money, int colonists, int grid, int daysWithoutShortage,
                      List<PlacedBuilding> buildings, ColonyStats stats) {}

    record NextDay(int fromDay) {}

    record NewBuilding(String type, int row, int col) {}

    record Upgrade(int fromLevel) {}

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
                balance.waterPerColonist(), balance.upgrades().multiplier(), rules.availableBuildings());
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

    @DeleteMapping("/colonies/{id}/buildings/{row}/{col}")
    ColonyView demolish(@PathVariable UUID id, @PathVariable int row, @PathVariable int col) {
        return view(colonies.demolish(id, row, col));
    }

    @PostMapping("/colonies/{id}/expansion")
    ColonyView expand(@PathVariable UUID id) {
        return view(colonies.expand(id));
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
        return new ColonyView(c.id(), c.day(), c.money(), c.colonists(), c.grid(), c.daysWithoutShortage(),
                c.buildings(), rules.stats(c));
    }
}
