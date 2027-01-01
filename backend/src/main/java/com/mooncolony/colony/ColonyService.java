package com.mooncolony.colony;

import java.util.UUID;
import java.util.function.UnaryOperator;

import com.mooncolony.rules.Colony;
import com.mooncolony.rules.ColonyRules;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
class ColonyService {

    private final ColonyRepository colonies;
    private final ColonyRules rules;

    ColonyService(ColonyRepository colonies, ColonyRules rules) {
        this.colonies = colonies;
        this.rules = rules;
    }

    Colony create() {
        var colony = rules.newColony(UUID.randomUUID());
        colonies.insert(colony);
        return colony;
    }

    @Transactional(readOnly = true)
    public Colony get(UUID id) {
        return colonies.find(id).orElseThrow(ColonyNotFound::new);
    }

    /**
     * Moves the colony from {@code fromDay} to the next day. Does nothing when that day is already over, so a repeated
     * request or a second open tab cannot make time run faster.
     */
    Colony advanceDay(UUID id, int fromDay) {
        return change(id, c -> c.day() == fromDay ? rules.advanceDay(c) : c);
    }

    Colony build(UUID id, String type, int row, int col) {
        return change(id, c -> rules.build(c, type, row, col));
    }

    Colony demolish(UUID id, int row, int col) {
        return change(id, c -> rules.demolish(c, row, col));
    }

    Colony expand(UUID id) {
        return change(id, rules::expand);
    }

    private Colony change(UUID id, UnaryOperator<Colony> action) {
        var before = colonies.findForUpdate(id).orElseThrow(ColonyNotFound::new);
        var after = action.apply(before);
        if (!after.equals(before)) {
            colonies.update(before, after);
        }
        return after;
    }

    static class ColonyNotFound extends RuntimeException {
    }
}
