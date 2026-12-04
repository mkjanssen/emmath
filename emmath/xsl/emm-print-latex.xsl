<?xml version="1.0" encoding="UTF-8"?>

<!-- Print (LaTeX/PDF) customizations for Explorations in Modern Mathematics.  -->
<!--                                                                            -->
<!-- Leaves blank space for handwritten answers after every question students  -->
<!-- are asked to answer, so a printed copy works as a workbook.  The web       -->
<!-- version does not use this file and is unaffected.                          -->
<!--                                                                            -->
<!-- It reuses PreTeXt's own "workspace" machinery, which normally only works   -->
<!-- inside a worksheet, by deciding here how much space each element gets.     -->
<!-- An explicit @workspace attribute in the source still takes precedence.     -->

<xsl:stylesheet xmlns:xsl="http://www.w3.org/1999/XSL/Transform" version="1.0">

<xsl:import href="./core/pretext-latex.xsl"/>

<!-- How much space to leave (use "in" or "cm").  Change these to taste.       -->
<!-- A question with no numbered parts, e.g. a one-paragraph activity          -->
<xsl:param name="emm.workspace.question" select="'1.5in'"/>
<!-- Each numbered part (ol/li) of a question                                  -->
<xsl:param name="emm.workspace.part" select="'1in'"/>
<!-- A numbered part that is just a short value to work with, e.g. "42, 6"     -->
<xsl:param name="emm.workspace.short-part" select="'0.6in'"/>
<!-- A part with at most this many characters counts as short                  -->
<xsl:param name="emm.workspace.short-length" select="20"/>

<!-- PreTeXt defines this length only when the source has a @workspace         -->
<!-- attribute somewhere, but the workspace it typesets always uses it.        -->
<xsl:param name="latex.preamble.late" select="'\ifdefined\ptxworkspacestrutwidth\else\newlength{\ptxworkspacestrutwidth}\setlength{\ptxworkspacestrutwidth}{0pt}\fi'"/>

<!-- The space PreTeXt should leave after an element, or empty for none -->
<xsl:template match="*" mode="sanitize-workspace">
    <xsl:variable name="prompt" select="ancestor-or-self::*[self::activity or self::exploration or self::investigation or self::project or self::exercise or self::principle or self::hypothesis or self::question][1]"/>
    <xsl:choose>
        <!-- an authored @workspace keeps PreTeXt's usual behavior -->
        <xsl:when test="@workspace">
            <xsl:apply-imports/>
        </xsl:when>
        <!-- nothing outside a prompt, or inside a hint, answer, or solution -->
        <xsl:when test="not($prompt) or ancestor-or-self::hint or ancestor-or-self::answer or ancestor-or-self::solution"/>
        <!-- a numbered part of the prompt's question -->
        <xsl:when test="self::li">
            <xsl:if test="parent::ol and not(ancestor::li) and (not($prompt/statement) or ancestor::statement[1]/parent::*[count(.|$prompt) = 1])">
                <xsl:choose>
                    <xsl:when test="string-length(normalize-space(.)) &lt;= $emm.workspace.short-length">
                        <xsl:value-of select="$emm.workspace.short-part"/>
                    </xsl:when>
                    <xsl:otherwise>
                        <xsl:value-of select="$emm.workspace.part"/>
                    </xsl:otherwise>
                </xsl:choose>
            </xsl:if>
        </xsl:when>
        <!-- the prompt itself: space at its end, unless its numbered parts -->
        <!-- already provide it (the question ends with its last part)      -->
        <xsl:when test="count(. | $prompt) = 1">
            <xsl:variable name="scope" select="statement | self::*[not(statement)]"/>
            <xsl:variable name="parts" select="$scope//ol/li[not(ancestor::li)][not(ancestor::hint or ancestor::answer or ancestor::solution)]"/>
            <xsl:variable name="last-list" select="$parts[last()]/parent::ol"/>
            <xsl:variable name="b-trailing" select="boolean(
                $last-list/following-sibling::*[not(self::hint or self::answer or self::solution or self::idx)]
                or $last-list/following-sibling::text()[normalize-space()]
                or $last-list/parent::p/following-sibling::*[not(self::hint or self::answer or self::solution or self::idx)])"/>
            <xsl:if test="not($parts) or $b-trailing">
                <xsl:value-of select="$emm.workspace.question"/>
            </xsl:if>
        </xsl:when>
        <!-- anything else inside a prompt (paragraphs, figures, ...) -->
        <xsl:otherwise/>
    </xsl:choose>
</xsl:template>

</xsl:stylesheet>
